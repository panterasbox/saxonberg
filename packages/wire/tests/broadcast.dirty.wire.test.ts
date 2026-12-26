/**
 * ⭐⭐ **The broadcast — the blocking drive** (the broadcast build;
 * the broadcast requirements' § The drive, retired with MR !791 — at `2e37e9b92e`), against the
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
 * - **W2** — step 7 (`rodney ticker` lists the crawl's lines with their
 *   sources: people, an open job on the plaza's noticeboard, a court case
 *   once one is contested — absent before — and the door), the welcome half
 *   of step 8 (a new player arriving by the stream's door is welcomed on the
 *   next crawl pass), step 10 (an own line, a preset, `--clear`, an unknown
 *   preset refused with the list; a line set off air waits), step 9 (short:
 *   11 real minutes of passes every 20 s — no line but the door repeats
 *   inside 10 minutes, and the crawl carries less rather than pad), and the
 *   arrival half of step 15 (after the restart, a second character of the
 *   welcomed account is welcomed nowhere).
 *   ⚠ Written, NOT run in W2.
 * - **W3** — the count half of step 8 (the `conversion` goal row is on the
 *   show; a newcomer by the door moves the goal panel's count and this
 *   broadcast's tally one higher on the open overlay, and a fresh overlay
 *   reads the same count) and of step 15 (after the restart the count is the
 *   documents' — the month's staged twin is two `stream-arrival` rows forced
 *   before it, one dated last month that never counts and one this month as
 *   the positive control — and the re-told arrival bumped nothing).
 *   ⚠ Written, NOT run in W3.
 * - **W4** — step 13 (`rodney alert --off`, a rehearsal raised while held:
 *   nothing plays and one waits; `--on` names the count released and it
 *   plays, worded; `rodney alert verdict` is a *Rehearsal* in the Saxonberg
 *   brand; an unknown kind lists the alerts; `rodney off` ends a hold and
 *   drops what waited). ⚠ Written, NOT run in W4.
 * - **W5** — step 11 (an unlinked Twitch sub plays the basic alert with the
 *   door; a linked one the full alert naming the character; three follows —
 *   read with the streamer's staged follower grant, after a baseline read —
 *   are one crawl line, no alert, and the tally three higher), step 12 (eight
 *   gift subs from one gifter are ONE alert with the table's words, then the
 *   raid's nameplate, in order; a Kick sub and a YouTube membership through
 *   the staged platforms play too), and step 14 (`/auth/twitch/link`
 *   answers a Google account — with the follower scope for the streamer
 *   when the world has Twitch configured — and once the account links
 *   Twitch, its next cheer is the full alert). ⚠ Written, NOT run in W5.
 * - **W6** — step 17's footage (after step 6, a mark pressed clear of every
 *   cut's window, so one clip is owed), step 17 (staged: a recording made
 *   with `ffmpeg testsrc` — its running timestamp the burned-in timecode, a
 *   hue that turns 36° a second so a frame one second off is a different
 *   picture — sized to the log fetched from the running world; `tools/clips
 *   --recording` cuts each clean mark into a horizontal and a 9:16 clip of
 *   exactly its window, skips every mark with no recording time or inside a
 *   cut, ranks human marks before signals, writes `vod.mp4` shorter by the
 *   widened cut with the join landing on the first frame after it, and
 *   `chapters.txt` on the cut timeline), and step 18 (staged: a stand-in
 *   YouTube API on a local port; `tools/clips --upload` refuses by name
 *   without `YT_CLIENT_SECRET`, then sends the VOD — `upload.json`'s title,
 *   the chapters in its description — and every clip, all `private`, and
 *   never the recording). ⚠ Needs `ffmpeg`, `ffprobe` and `python3` on PATH;
 *   the steps throw, naming the missing one, rather than skip.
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
import { spawn, spawnSync } from 'child_process';
import { createHash } from 'crypto';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs';
import { createServer, type IncomingMessage } from 'http';
import type { AddressInfo } from 'net';
import { tmpdir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  expectRefused,
  restartWorld,
  forceDocument,
  standIn,
  fundedAccount,
  PLAZA,
  SERVER_URL,
  type CapturedEnvelope,
} from '../src/harness';

export const DIRTY_REASON =
  'files a broadcast log (a `documents` row a nightly reset keeps), a program, ' +
  'stream tokens, and tunes the signal and outro settings';

declareFile({
  file: 'broadcast.dirty.wire.test.ts',
  // `saxonberg` ships the Moderators' Guild the constable is hired from (alpha-places D23).
  packs: ['platform', 'test-fixtures', 'saxonberg'],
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

/** Drive Kick's or YouTube's side of the wire (`TestHooks.stageSupport`, broadcast W5). */
async function platform(service: 'kick' | 'youtube', op: string, spec: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const res = await fetch(`${SERVER_URL()}/auth/test-platform`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ service, op, ...spec }),
  });
  const out = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(`test-platform ${service} ${op} failed (${res.status}): ${JSON.stringify(out)}`);
  return out;
}

/** The staged twitch user id test-login gives a handle's linked Twitch account. */
const linkedTwitchId = (handle: string): string => `e2e:${handle.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'default'}`;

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

  /**
   * ⚠ Listen BEFORE `open` resolves (broadcast D58): the server sends the
   * snapshot in the same tick as the 101, so the two often land in one TCP
   * read, and `ws` emits that first frame before an `await`'s continuation
   * runs — a listener attached after the await never hears it.
   */
  static async open(door: 'broadcast' | 'control', token: string): Promise<TokenSocket> {
    const ws = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/?${door}=${encodeURIComponent(token)}`);
    const socket = new TokenSocket(ws);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
      ws.once('unexpected-response', (_req, res) => reject(new Error(`${door} upgrade: ${res.statusCode}`)));
    });
    return socket;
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

  /** Stand in for Rodney's crawl (D6): ask for the next pass and read its lines. */
  async crawl(): Promise<Array<{ source: string; text: string }>> {
    const since = this.heard.length;
    this.ws.send(JSON.stringify({ type: 'crawl-next' }));
    await until('a crawl pass', async () => this.heard.slice(since).some((e) => e.type === 'stream-event' && e.kind === 'crawl'));
    const e = this.heard.slice(since).find((x) => x.type === 'stream-event' && x.kind === 'crawl')!;
    return e.lines as Array<{ source: string; text: string }>;
  }

  /** The alerts heard after `since` (broadcast D9), in the order they came. */
  alertsSince(since: number): Array<Record<string, unknown>> {
    return this.heard.slice(since).filter((e) => e.type === 'stream-event' && e.kind === 'alert') as Array<Record<string, unknown>>;
  }

  close(): void {
    this.ws.close();
  }
}

/** The Moderators' Guild and the Constabulary — a constable files step 7's case. */
const GUILD = '/guild/moderators';
const CONSTABULARY = '/compact/executive/organization/constabulary';

/** The case number a seat's act gives (`Asked the court for 1 day: case 7.`). */
function caseOf(text: string): number {
  const n = /Asked the court for [^:]+: case (\d+)\./.exec(text)?.[1];
  if (!n) throw new Error(`no case number in: ${text}`);
  return Number(n);
}

/** The entry number an act's answer gives (`Entry 12: …`). */
function entryOf(text: string): number {
  const n = /Entry (\d+):/.exec(text)?.[1];
  if (!n) throw new Error(`no entry number in: ${text}`);
  return Number(n);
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
/** The host's program, and the YouTube channel its linked Google identity stepped up with (W5). */
let showName = '';
let hostYoutube = '';
/** The host's linked carriers — the same on every login (the restart re-opens with them). */
const hostLinks = (): { twitch: string; kick: string; youtube: string } => ({ twitch: hostLogin, kick: hostLogin, youtube: hostYoutube });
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
/** Step 7's mute, lifted in afterAll so a rerun starts clean. */
const liveMutes: number[] = [];
/** Step 8's newcomer — step 15 brings a second character of the same account. */
let newcomerHandle = '';
/** Sessions the W2 steps opened, closed in afterAll. */
const extras: Session[] = [];
/** Step 8's goal count after the newcomer — step 15 reads it again after the restart. */
let goalAfter = -1;

// ── Steps 17–18: the clip tooling on the owner's machine (broadcast D11) ──

/** `tools/clips`, from this file. */
const CLIPS = fileURLToPath(new URL('../../../tools/clips', import.meta.url));

/** The log as `GET /api/stream/log` answers it (the fields steps 17–18 read). */
interface RestLog {
  title: string;
  startedAt: number;
  window: { backMs: number; forwardMs: number };
  entries: Array<{ kind: string; at: number; rec: number | null; label: string | null; n?: number }>;
}

/** What `tools/clips` writes into `edit-list.json` (the fields the steps read). */
interface EditList {
  recording: string;
  duration: number;
  removed: Array<{ from: number; to: number }>;
  removedSeconds: number;
  cuts: Array<{ from: number; to: number; removed: { from: number; to: number } }>;  // a cut outside the recording refuses the run (D61)
  marks: Array<{ n: number; kind: string; label: string | null; rec: number | null; from?: number; to?: number; clip?: string; short?: string; skipped?: string }>;
  chapters: Array<{ label: string; vod: number }>;
}

/** Step 17's scratch: a fake home (clips.env, the grant) and a fake OBS folder. */
let clipsRoot = '';
let clipsHome = '';
let obsDir = '';
let recordingFile = '';
let clipsDir = '';

/** Throw, naming it, when a tool the steps need is not on PATH (never a silent skip). */
function needOnPath(...tools: string[]): void {
  for (const tool of tools) {
    const probe = spawnSync(tool, tool === 'python3' ? ['--version'] : ['-version'], { encoding: 'utf8' });
    if (probe.error || probe.status !== 0) throw new Error(`steps 17–18 need ${tool} on PATH`);
  }
}

/** Run a command to completion; throw with its stderr on failure. */
function sh(cmd: string, args: string[]): Buffer {
  const r = spawnSync(cmd, args, { maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed: ${String(r.stderr)}`);
  return r.stdout;
}

/** Run `tools/clips` with the fake home — ASYNC, so step 18's stand-in YouTube (in this process) can answer it. */
function clipsTool(args: string[]): Promise<{ code: number | null; out: string; err: string }> {
  return new Promise((resolve) => {
    const p = spawn('python3', [CLIPS, ...args], { env: { ...process.env, HOME: clipsHome } });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += String(d)));
    p.stderr.on('data', (d) => (err += String(d)));
    p.on('close', (code) => resolve({ code, out, err }));
  });
}

/** Write the fake home's `clips.env`. */
function writeClipsEnv(extra: Record<string, string> = {}): void {
  const env = { SAXONBERG_URL: SERVER_URL(), SAXONBERG_CONTROL_TOKEN: controlToken, OBS_RECORDINGS_DIR: obsDir, ...extra };
  const dir = join(clipsHome, '.config', 'saxonberg');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'clips.env'), Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
}

/** A file's duration in seconds. */
function durationOf(file: string): number {
  return Number(JSON.parse(String(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', file]))).format.duration);
}

/** A file's first video stream's size. */
function sizeOf(file: string): { width: number; height: number } {
  const out = JSON.parse(String(sh('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', file])));
  return out.streams[0] as { width: number; height: number };
}

/** One frame at `t` seconds, as small RGB bytes. */
function frameAt(file: string, t: number): Buffer {
  return sh('ffmpeg', ['-v', 'error', '-ss', Math.max(0, t).toFixed(3), '-i', file, '-frames:v', '1', '-vf', 'scale=64:36,format=rgb24', '-f', 'rawvideo', '-']);
}

/** The mean absolute difference of two frames (0 = the same picture). */
function frameDiff(a: Buffer, b: Buffer): number {
  expect(a.length, 'two frames of one size').toBe(b.length);
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i]! - b[i]!);
  return sum / a.length;
}

/** A recording time on the cut timeline — the rule restated, so the tool is checked against it rather than itself. */
function onVod(t: number, removed: Array<{ from: number; to: number }>): number {
  let shift = 0;
  for (const r of removed) {
    if (t >= r.to) shift += r.to - r.from;
    else if (t > r.from) return r.from - shift;
    else break;
  }
  return t - shift;
}

/** `m:ss` / `h:mm:ss` in seconds. */
const chapterSecs = (clock: string): number => clock.split(':').map(Number).reduce((acc, n) => acc * 60 + n, 0);

const sha256 = (buf: Buffer): string => createHash('sha256').update(buf).digest('hex');

/** The goal count and the tally on the overlay's latest show, or null before the feed has read them. */
function onOverlay(sock: TokenSocket): { goal: number | null; period: string | null; players: number | null } {
  const states = sock.heard.filter((e) => e.type === 'stream-state');
  const state = (states[states.length - 1]?.state ?? {}) as {
    metrics?: Record<string, { value: number; period: string }>;
    tally?: { players: number };
  };
  const goal = state.metrics?.['stream-arrivals-month'];
  return { goal: goal?.value ?? null, period: goal?.period ?? null, players: state.tally?.players ?? null };
}

/** This UTC month's `YYYY-MM` and its first instant — the host's program keeps no calendar, so its month is UTC (D8). */
function utcMonth(now = Date.now()): { period: string; startMs: number } {
  const d = new Date(now);
  const startMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  return { period: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`, startMs };
}

/** A `stream-arrival` path no account hashes to — the drive's own rows. */
const twinPath = (tag: string): string =>
  `/platform/stream-arrivals/${(tag + RUN).split('').map((c) => c.charCodeAt(0).toString(16)).join('').padEnd(64, '0').slice(0, 64)}`;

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
  hostYoutube = `UCbchost${RUN}`;
  host = await Session.open(hostHandle, { startLocation: PLAZA, linked: hostLinks() });
  const show = `bcshow${RUN}`;
  showName = show;
  expectOk(await host.cmd('apps install rodney'));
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
  // W5: the numbers poll (which reads the Twitch followers) every 3 s, not every minute.
  await tune('stream.statsPollMs', '3000', '60000');
  for (const n of ['a', 'b', 'c', 'd']) crowd.push(await standIn(PLAZA, `bc-${n}`));
}, 300_000);

afterAll(async () => {
  for (const n of liveMutes) await founder?.cmd(`mod mute --entry ${n} --lift`).catch(() => undefined);
  for (const s of extras) if (s.isOpen()) s.close();
  for (const [key, value] of configured) await founder?.cmd(`config ${key} ${value}`).catch(() => undefined);
  feed?.close();
  if (clipsRoot) rmSync(clipsRoot, { recursive: true, force: true });
  for (const s of crowd) s.close();
  host?.close();
  founder?.close();
});

suite('broadcast — the blocking drive (W1: the log; W2: the crawl; W3: the goal; W4: alerts; W5: intake; W6: clips)', () => {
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
    for (const s of laughers) expectOk(await s.cmd('react laugh'));
    await until('a reaction signal in the log', async () => {
      log = await said(host, 'rodney log');
      return /\(signal: reactions — 3 laughs\)/.test(log);
    }, 20_000);
    expected.push(new RegExp(`${T} ${T} mark \\(signal: reactions — 3 laughs\\) ${T}–${T}`));
  }, 120_000);

  it('step 17\'s footage — a mark pressed clear of every cut\'s window, so the night owes one clip', async () => {
    // Step 3's cut and its marks overlap (they were pressed together), and so
    // may step 6's signals: without this mark the clip tooling would owe no
    // clip at all and step 17 would hold nothing.
    const log = (await logOverRest(controlToken)).body as unknown as RestLog;
    const cutRecs = log.entries.filter((e) => e.kind === 'cut' && e.rec !== null).map((e) => e.rec!);
    expect(cutRecs.length, 'step 3 cut with a recording time').toBeGreaterThanOrEqual(1);
    // Clear of the cut's forward reach, a keyframe's widening (2 s in step
    // 17's recording) and this mark's own back reach, with a margin.
    const clearAt = Math.max(...cutRecs) + log.window.forwardMs + log.window.backMs + 5_000;
    const wait = clearAt - (Date.now() - obsRecordStart);
    if (wait > 0) await sleep(wait);
    reportRecording();
    await sleep(300);
    const line = await said(host, 'rodney mark the clean take');
    expect(line, line).toMatch(new RegExp(`^Marked ${T} "the clean take" — ${T} to ${T}, in "the glass trade"\\.$`));
    expected.push(new RegExp(`${T} ${T} mark the clean take ${T}–${T}`));
  }, 180_000);

  it('step 7 — `rodney ticker` lists the crawl\'s lines with their sources: people, an open job, a court case once contested, the door', async () => {
    // The arrival place, for this run, is the testbed plaza: its noticeboard and its Locality.
    const current = await said(founder, 'config defaultStartLocation');
    const shipped = /\/[\w/.-]+/.exec(current)?.[0];
    expect(shipped, current).toBeDefined();
    await tune('defaultStartLocation', PLAZA, shipped!);

    // An open job on the plaza's noticeboard — a supply nobody has filled:
    // `clean here` is refused on a plaza whose floor is already clean
    // (*that condition already holds*), and `watch <place> for <n> hours
    // for <reward>` never binds (the view's condition is greedy only up to
    // the FIRST `for`).
    const posterHandle = uniqueHandle('bc-poster');
    await fundedAccount(posterHandle, 20);
    // ⚠ fundedAccount signs the founder in AT THE BANK (to vacate the
    // governor's seat), which moves the founder's body there: back to the
    // plaza, where `house appoint` must reach the constable.
    founder.close();
    // In the jury pool too (it is account tenure): the court line below is a juror's.
    founder = await Session.open('founder', { startLocation: PLAZA, accountAgeS: 10 * 365 * 86_400 });
    const poster = await Session.open(posterHandle, { startLocation: PLAZA });
    extras.push(poster);
    expectOk(await poster.cmd('job post supply 2 litres of milk to here for 5'));

    // A constable files a case, and the accused contests it: the jury's poll opens.
    const constHandle = uniqueHandle('bc-const');
    const accusedHandle = uniqueHandle('bc-accused');
    const constable = await Session.open(constHandle, { startLocation: PLAZA, accountAgeS: 86_400 });
    const accused = await Session.open(accusedHandle, { startLocation: PLAZA, accountAgeS: 86_400 });
    extras.push(constable, accused);
    for (const s of [constable, accused]) {
      expectOk(await s.cmd('introduce'));
      await s.cmd('chat join help');
    }
    expectOk(await founder.cmd(`house appoint ${constHandle} to member at ${GUILD}`));
    expectOk(await founder.cmd(`house appoint ${constHandle} to constable at ${CONSTABULARY}`));
    const act = await said(constable, `mod mute ${accusedHandle} --in help --for 1h --rule 2 --propose 1d`);
    const caseN = caseOf(act);
    liveMutes.push(entryOf(act));

    // ⚠ B2: before the contest, no court line for the case.
    const before = await said(host, 'rodney ticker');
    expect(before, before).not.toContain(`Court day: case ${caseN} is open`);

    expectOk(await accused.cmd(`court contest ${caseN} it was a quote`));
    const view = await said(founder, `court case ${caseN}`);
    const poll = Number(/The advisory jury: poll (\d+) under this case/.exec(view)?.[1] ?? 0);
    expect(poll, view).toBeGreaterThan(0);

    const listing = await said(host, 'rodney ticker');
    expect(listing, listing).toMatch(/^The crawl now \(a line won't come back for 10 minutes\):/);
    expect(listing, listing).toMatch(/\bpeople \d+ (person|people) in Saxonberg right now — \d+ in \S/);
    expect(listing, listing).toMatch(/\bwork deliver .*milk.* · pays .+ · .+ in \S/);
    // ⭐ G5 (court D11; broadcast D61): the court line rides only the crawl of a host who
    // holds the court — the jury pool, today the founder. This host does not, so it is absent
    // here and present on the founder's crawl (the positive control).
    expect(listing, listing).not.toContain(`Court day: case ${caseN} is open`);
    expectOk(await founder.cmd('apps install rodney'));
    expectOk(await founder.cmd(`program create bcfounder${RUN}`));
    expectOk(await founder.cmd(`program run bcfounder${RUN}`));
    const courtHeld = await said(founder, 'rodney ticker');
    expect(courtHeld, courtHeld).toContain(`court Court day: case ${caseN} is open — the jury votes inside (poll ${poll})`);
    expect(listing, listing).toMatch(/\bdoor panterasbox\.com — sign in and you arrive in \S/);
    expect(listing, listing).toContain('Nothing of yours. `rodney ticker <line>` adds one.');
    // The door closes the list.
    const rows = listing.split('\n').map((l) => l.trim()).filter((l) => l !== '');
    expect(rows[rows.length - 2], listing).toMatch(/^door /);
  }, 300_000);

  it('step 8, the welcome half — a new player arriving by the stream is welcomed on the next crawl pass', async () => {
    newcomerHandle = uniqueHandle('bc-new');
    // Letters only: a character name keeps no digits.
    const name = `Heron${Date.now().toString(36).slice(-4).replace(/[^a-z]/g, '')}x`;
    const newcomer = await Session.embody(newcomerHandle, { name }, { from: 'stream' });
    extras.push(newcomer);
    const welcome = new RegExp(`^Welcome, ${name} — straight from the stream!$`, 'i');
    let lines: Array<{ source: string; text: string }> = [];
    await until('the welcome on the crawl', async () => {
      lines = await feed.crawl();
      return lines.some((l) => l.source === 'arrivals' && welcome.test(l.text));
    }, 30_000);
    // Shown once: the next pass does not carry it again.
    const again = await feed.crawl();
    expect(again.some((l) => welcome.test(l.text)), JSON.stringify(again)).toBe(false);
    newcomer.close();
  }, 120_000);

  it('step 8, the count half — the newcomer moves the conversion goal panel one higher, and this broadcast\'s tally', async () => {
    // Step 8's welcome half ran first: its newcomer is in the count already.
    expect(newcomerHandle, 'the welcome half ran').not.toBe('');
    const panels = (feed.heard.filter((e) => e.type === 'stream-state').pop()?.state as { panels?: Array<{ key: string; when: string; metric?: string; target?: number }> }).panels ?? [];
    expect(panels.find((p) => p.key === 'conversion'), JSON.stringify(panels)).toMatchObject({ when: 'goal', metric: 'stream-arrivals-month', target: 25 });
    // The push the arrival caused reached the overlay that was open: the goal and the tally.
    await until('the goal and the tally on the open overlay', async () => onOverlay(feed).goal !== null && onOverlay(feed).players !== null);
    const now = onOverlay(feed);
    expect(now.period).toBe(utcMonth().period);
    expect(now.players, 'the newcomer is on this broadcast\'s tally').toBeGreaterThanOrEqual(1);

    // ⭐ One higher, by construction: a second newcomer by the door, the count before and after.
    const before = now.goal!;
    const playersBefore = now.players!;
    const name = `Plover${Date.now().toString(36).slice(-4).replace(/[^a-z]/g, '')}x`;
    const another = await Session.embody(uniqueHandle('bc-new2'), { name }, { from: 'stream' });
    extras.push(another);
    await until('the goal and the tally one higher', async () => {
      const latest = onOverlay(feed);
      return latest.goal === before + 1 && latest.players === playersBefore + 1;
    }, 30_000);
    const fresh = await TokenSocket.open('broadcast', overlayToken);
    try {
      await until('a fresh overlay\'s goal', async () => onOverlay(fresh).goal !== null);
      expect(onOverlay(fresh).goal).toBe(before + 1);
    } finally {
      fresh.close();
    }
    another.close();
    goalAfter = before + 1;

    // ⭐ The month's twin (step 15, staged): two filed arrivals the drive writes
    // itself — one dated LAST month (never counted) and one this month (the
    // positive control that the key range reads a forced row). Written before
    // the restart, so the count after it is read from the documents alone.
    const { startMs } = utcMonth();
    const lastMonth = startMs - 3_600_000;
    const thisMonth = Math.max(startMs, Date.now() - 60_000);
    await forceDocument(twinPath('last'), 'stream-arrival', { at: lastMonth, door: 'stream', streamAt: lastMonth });
    await forceDocument(twinPath('this'), 'stream-arrival', { at: thisMonth, door: 'stream', streamAt: thisMonth });
  }, 180_000);

  it('step 10 — an own line, a preset, then `--clear`: each on, then off, the crawl; an unknown preset is refused with the list; off air a line waits', async () => {
    const own = 'Free pizza in the lounge';
    expect(await said(host, `rodney ticker ${own}`)).toBe('On the crawl every pass until you clear it or the broadcast ends.');
    let pass = await feed.crawl();
    expect(pass[0], JSON.stringify(pass)).toEqual({ source: 'own', text: own });
    expect(pass[pass.length - 1]?.source).toBe('door');

    const brb = 'Back in a few — the lounge is open: panterasbox.com';
    expect(await said(host, 'rodney ticker --preset brb')).toBe(`On the crawl: "${brb}"`);
    pass = await feed.crawl();
    expect(pass.slice(0, 2), JSON.stringify(pass)).toEqual([
      { source: 'own', text: own },
      { source: 'preset', text: brb },
    ]);
    const listed = await said(host, 'rodney ticker');
    expect(listed, listed).toContain(`own ${own}`);
    expect(listed, listed).not.toContain('Nothing of yours.');

    expect(await refused(host, 'rodney ticker --preset nope')).toBe(
      'There\'s no ticker preset "nope". Presets: brb, soon, lounge, ending.',
    );

    expect(await said(host, 'rodney ticker --clear')).toBe('Your lines are off the crawl.');
    pass = await feed.crawl();
    expect(pass.map((l) => l.text), JSON.stringify(pass)).not.toContain(own);
    expect(pass.map((l) => l.text)).not.toContain(brb);
    expect(await said(host, 'rodney ticker --clear')).toBe('You have no lines on the crawl.');

    // Off air, a line waits for the next broadcast.
    const fresh = await Session.open(uniqueHandle('bc-offair'), { startLocation: PLAZA });
    try {
      expectOk(await fresh.cmd('apps install rodney'));
      expectOk(await fresh.cmd(`program create bcoff${RUN}`));
      expectOk(await fresh.cmd(`program run bcoff${RUN}`));
      expect(await said(fresh, 'rodney ticker Free pizza')).toBe(
        "On the crawl from your next broadcast's start until you clear it.",
      );
      expect(await said(fresh, 'rodney ticker --clear')).toBe('Your lines are off the crawl.');
    } finally {
      fresh.close();
    }
  }, 120_000);

  it('step 9 (short) — 11 real minutes of passes: no line but the door repeats inside 10 minutes, and the crawl carries less rather than pad', async () => {
    const shownAt = new Map<string, number>();
    const lengths: number[] = [];
    const end = Date.now() + 11 * 60_000;
    while (Date.now() < end) {
      const pass = await feed.crawl();
      const at = Date.now();
      expect(pass[pass.length - 1]?.source, JSON.stringify(pass)).toBe('door');
      lengths.push(pass.length);
      for (const line of pass) {
        // The surface: the door, and your own and preset lines, ride every
        // pass — the only lines allowed to return (step 10 clears its own).
        if (line.source === 'door' || line.source === 'own' || line.source === 'preset') continue;
        // The people line is ONE line whose count moves.
        const key = line.source === 'people' ? 'people' : `${line.source}:${line.text}`;
        const last = shownAt.get(key);
        if (last !== undefined) {
          expect(at - last, `"${line.text}" came back after ${Math.round((at - last) / 1000)} s`).toBeGreaterThanOrEqual(598_000);
        }
        shownAt.set(key, at);
      }
      await sleep(20_000);
    }
    // Never padded: with nothing fresh, a pass is the door alone.
    expect(Math.min(...lengths), JSON.stringify(lengths)).toBe(1);
  }, 900_000);

  it('step 13 — `rodney alert --off`, then an alert is raised: nothing plays, one waits; `--on` plays it; `rodney alert verdict` plays a Rehearsal in the Saxonberg brand', async () => {
    expect(await said(host, 'rodney alert --off')).toBe('Alerts held — they queue until `rodney alert --on`. 0 waiting.');
    const held = feed.heard.length;
    expect(await said(host, 'rodney alert sub --unlinked')).toBe(
      "Rehearsal: the basic sub alert is queued (Pantera's Box, outline).",
    );
    await sleep(2_000);
    expect(feed.alertsSince(held), 'nothing plays while held').toEqual([]);
    expect(await said(host, 'rodney alert --off')).toBe('Alerts held — they queue until `rodney alert --on`. 1 waiting.');

    expect(await said(host, 'rodney alert --on')).toBe('Alerts on — 1 waiting will play now.');
    await until('the held alert', async () => feed.alertsSince(held).length >= 1);
    expect(feed.alertsSince(held)[0]).toMatchObject({
      alert: 'sub',
      brand: 'panteras-box',
      animation: 'hex',
      linked: false,
      rehearsal: true,
      words: "Rehearsal is entered among the show's subscribers. Link your Twitch at panterasbox.com and the realm will know your name.",
      sound: 'sound/stamp.ogg',
    });

    const verdictAt = feed.heard.length;
    expect(await said(host, 'rodney alert verdict')).toBe('Rehearsal: the verdict alert is queued (Saxonberg).');
    await until('the verdict rehearsal', async () => feed.alertsSince(verdictAt).length >= 1);
    expect(feed.alertsSince(verdictAt)[0]).toMatchObject({
      alert: 'verdict', brand: 'saxonberg', animation: 'seal', linked: true, rehearsal: true, words: 'Rehearsal', sound: 'sound/verdict.ogg',
    });

    const subAt = feed.heard.length;
    expect(await said(host, 'rodney alert sub')).toBe("Rehearsal: the sub alert is queued (Pantera's Box).");
    await until('the linked sub rehearsal', async () => feed.alertsSince(subAt).length >= 1);
    expect(feed.alertsSince(subAt)[0]).toMatchObject({
      linked: true, words: "The Capital House records that Rehearsal is entered among the show's subscribers.",
    });

    // An unknown kind is refused with the list.
    expect(await refused(host, 'rodney alert hug')).toBe(
      'There\'s no alert "hug". Alerts: sub, gift, bits, raid, member, superchat, arrival, verdict, tip.',
    );

    // `rodney off` ends a hold and drops what waited (a streamer of their own, so this broadcast runs on).
    const other = await Session.open(uniqueHandle('bc-hold'), { startLocation: PLAZA });
    try {
      expectOk(await other.cmd('apps install rodney'));
      expectOk(await other.cmd(`program create bchold${RUN}`));
      expectOk(await other.cmd(`program run bchold${RUN}`));
      expectOk(await other.cmd('rodney start'));
      expect(await said(other, 'rodney alert --off')).toBe('Alerts held — they queue until `rodney alert --on`. 0 waiting.');
      expectOk(await other.cmd('rodney alert raid'));
      expect(await said(other, 'rodney alert --off')).toBe('Alerts held — they queue until `rodney alert --on`. 1 waiting.');
      expectOk(await other.cmd('rodney off'));
      expect(await said(other, 'rodney alert --on')).toBe('Alerts on — 0 waiting will play now.');
    } finally {
      other.close();
    }
  }, 120_000);

  it('step 11 (staged) — an unlinked Twitch sub, then a linked one: the basic alert with the door, then the full one naming the character; three follows are one crawl line, no alert, and the tally +3', async () => {
    // A linked Twitch account whose character the drive names.
    const fanName = `Heron${Date.now().toString(36).slice(-4).replace(/[^a-z]/g, '')}x`;
    const fanHandle = uniqueHandle('bc-fan');
    const fanLogin = `bcfan${RUN}`;
    const fan = await Session.embody(fanHandle, { name: fanName }, { linked: { twitch: fanLogin } });
    extras.push(fan);
    const subsOf = (since: number) => feed.alertsSince(since).filter((a) => a.alert === 'sub');

    const unlinkedAt = feed.heard.length;
    const stranger = `bcsub${RUN}`;
    await twitch('support', { channel: hostLogin, notice: 'sub', chatter: { id: `e2e:${stranger}`, login: stranger, name: stranger } });
    await until('the unlinked sub alert', async () => subsOf(unlinkedAt).length >= 1);
    expect(subsOf(unlinkedAt)[0]).toMatchObject({
      brand: 'panteras-box',
      animation: 'hex',
      linked: false,
      rehearsal: false,
      words: `${stranger} is entered among the show's subscribers. Link your Twitch at panterasbox.com and the realm will know your name.`,
      sound: 'sound/stamp.ogg',
    });

    const linkedAt = feed.heard.length;
    await twitch('support', { channel: hostLogin, notice: 'sub', chatter: { id: linkedTwitchId(fanHandle), login: fanLogin, name: fanLogin } });
    await until('the linked sub alert', async () => subsOf(linkedAt).length >= 1);
    expect(subsOf(linkedAt)[0]).toMatchObject({
      linked: true,
      words: `The Capital House records that ${fanName} is entered among the show's subscribers.`,
      sound: 'sound/enrolled.ogg',
    });
    // ⚠ B2: the character is named, never the platform login.
    expect(String(subsOf(linkedAt)[0]!.words)).not.toContain(fanLogin);

    // Follows: the streamer's staged consent and one existing follower, a
    // poll to take the baseline (the existing follower is nobody's news),
    // then three new follows.
    const tallyFollows = (): number =>
      ((feed.heard.filter((e) => e.type === 'stream-state').pop()?.state as { tally?: { follows?: number } } | undefined)?.tally?.follows ?? 0);
    const old = `bcold${RUN}`;
    await twitch('followers', { channel: hostLogin, grant: linkedTwitchId(hostHandle), followers: [{ id: `e2e:${old}`, login: old, name: old }] });
    await sleep(8_000);
    const before = tallyFollows();
    const followAt = feed.heard.length;
    const names = ['a', 'b', 'c'].map((n) => `bcfol${n}${RUN}`);
    await twitch('followers', { channel: hostLogin, followers: names.map((n) => ({ id: `e2e:${n}`, login: n, name: n })) });
    await until('the tally three higher', async () => tallyFollows() === before + 3, 20_000);
    const pass = await feed.crawl();
    const follows = pass.filter((l) => l.source === 'follows');
    expect(follows, JSON.stringify(pass)).toHaveLength(1);
    expect(follows[0]!.text).toMatch(/^bcfol[abc]\d+ and 2 others are following — .+ is open: panterasbox\.com$/);
    expect(follows[0]!.text).not.toContain(old);
    expect(feed.alertsSince(followAt), 'a follow never interrupts').toEqual([]);
    fan.close();
  }, 180_000);

  it('step 12 (staged) — eight gift subs from one gifter inside 10 s, then a raid: ONE gift alert with the count, then the Bobalu raid alert, in order; a YouTube membership and a Kick sub play too', async () => {
    const at = feed.heard.length;
    const giver = `bcgiver${RUN}`;
    for (let i = 0; i < 8; i++) {
      await twitch('support', { channel: hostLogin, notice: 'sub_gift', chatter: { id: `e2e:${giver}`, login: giver, name: giver } });
    }
    await sleep(500);
    const raider = `bcraider${RUN}`;
    await twitch('support', { channel: hostLogin, notice: 'raid', chatter: { id: `e2e:${raider}`, login: raider, name: raider }, viewers: 42 });
    await until('the gift and the raid', async () => feed.alertsSince(at).length >= 2, 30_000);
    await sleep(1_000);
    const played = feed.alertsSince(at);
    // ⭐ The burst is ONE alert, worded by the requirements' table, and the raid waits behind it.
    expect(played.map((a) => a.alert), JSON.stringify(played)).toEqual(['gift', 'raid']);
    expect(played[0]).toMatchObject({
      brand: 'panteras-box',
      linked: false,
      count: 8,
      words: `${giver} has entered 8 names on the rolls. Link your Twitch at panterasbox.com and the realm will know your name.`,
    });
    expect(played[1]).toMatchObject({
      brand: 'bobalu',
      animation: 'nameplate',
      words: `The Capital House receives a delegation from ${raider}, 42 strong.`,
      sound: 'sound/fanfare-nameplate.ogg',
    });

    // Kick and YouTube: the staged platforms under the real readers, the feeds attached (the reads re-open).
    await platform('kick', 'install');
    await platform('youtube', 'install');
    expectOk(await host.cmd(`program channel ${showName} kick`));
    expectOk(await host.cmd(`program channel ${showName} youtube`));
    await until('the Kick subscriptions and the YouTube read', async () => {
      const st = await platform('kick', 'state');
      const kick = st.kick as Array<{ events: string[] }>;
      return kick.some((k) => k.events.includes('channel.subscription.new')) && (st.youtubeReads as number) >= 1;
    }, 30_000);
    const elsewhere = feed.heard.length;
    const kfan = `bckick${RUN}`;
    await platform('kick', 'event', { channel: hostLogin, type: 'channel.subscription.new', payload: { subscriber: { user_id: `kick-${RUN}`, username: kfan }, duration: 1 } });
    await until('the Kick sub', async () => feed.alertsSince(elsewhere).some((a) => a.alert === 'sub'));
    await platform('youtube', 'event', { item: { snippet: { type: 'newSponsorEvent', displayMessage: 'Welcome!' }, authorDetails: { channelId: `UCytfan${RUN}`, displayName: `YtFan${RUN}` } } });
    await until('the YouTube membership', async () => feed.alertsSince(elsewhere).some((a) => a.alert === 'member'));
    const two = feed.alertsSince(elsewhere);
    expect(two.find((a) => a.alert === 'sub')?.words).toBe(
      `${kfan} is entered among the show's subscribers. Link your Kick at panterasbox.com and the realm will know your name.`,
    );
    expect(two.find((a) => a.alert === 'member')?.words).toBe(
      `YtFan${RUN} is entered among the show's subscribers. Link your YouTube at panterasbox.com and the realm will know your name.`,
    );
  }, 180_000);

  it('step 14 — a Google player can link Twitch (the streamer\'s link asks for the follower read); once linked, their next Twitch event is a full alert', async () => {
    const handle = uniqueHandle('bc-google');
    const name = `Wren${Date.now().toString(36).slice(-4).replace(/[^a-z]/g, '')}x`;
    const player = await Session.embody(handle, { name });
    extras.push(player);

    // The link route answers a Google-only account; Twitch's own consent is not reachable from a drive.
    const link = async (s: Session, query = ''): Promise<string> => {
      const res = await fetch(`${SERVER_URL()}/auth/twitch/link${query}`, { headers: { cookie: s.cookie }, redirect: 'manual' });
      expect(res.status, `link answered ${res.status}`).toBe(302);
      return res.headers.get('location') ?? '';
    };
    const plainLink = await link(player);
    if (/link=unavailable/.test(plainLink)) {
      // This world has no Twitch app configured: the route is reachable and says so.
      console.log('wire: step 14 — Twitch is not configured in this world; the consent redirect is unchecked');
    } else {
      expect(plainLink).toMatch(/^https:\/\/id\.twitch\.tv\//);
      expect(decodeURIComponent(plainLink)).not.toContain('moderator:read:followers');
      const streamerLink = await link(host, '?scope=moderator:read:followers');
      expect(decodeURIComponent(streamerLink)).toContain('moderator:read:followers');
      expect(await link(host, '?scope=channel:manage:broadcast')).toMatch(/link=failure/);
    }

    // Before linking: their Twitch event is the basic alert. After: the full one, naming the character.
    const login = `bcgoog${RUN}`;
    const chatter = { id: linkedTwitchId(handle), login, name: login };
    const before = feed.heard.length;
    await twitch('support', { channel: hostLogin, notice: 'cheer', chatter, bits: 100, messageId: `bc${RUN}-cheer1`, text: 'Cheer100 love it' });
    await until('the basic bits alert', async () => feed.alertsSince(before).some((a) => a.alert === 'bits'));
    expect(feed.alertsSince(before).find((a) => a.alert === 'bits')).toMatchObject({
      linked: false,
      words: `The Treasury acknowledges a contribution from ${login}. Link your Twitch at panterasbox.com and the realm will know your name.`,
    });

    player.close();
    const linked = await Session.open(handle, { startLocation: PLAZA, linked: { twitch: login } });
    extras.push(linked);
    const after = feed.heard.length;
    await twitch('support', { channel: hostLogin, notice: 'cheer', chatter, bits: 5000, messageId: `bc${RUN}-cheer2`, text: 'Cheer5000 again' });
    await until('the full bits alert', async () => feed.alertsSince(after).some((a) => a.alert === 'bits'));
    // The act, not the amount: no number on the alert.
    expect(feed.alertsSince(after).find((a) => a.alert === 'bits')).toMatchObject({
      linked: true,
      words: `The Treasury acknowledges a contribution from ${name}.`,
      sound: 'sound/strongbox.ogg',
    });
    linked.close();
  }, 180_000);

  it('step 15, the log half (staged) — after a restart `rodney log` still holds every entry', async () => {
    feed.close();
    host.close();
    const stop = await restartWorld();
    expect(stop, 'the world restarts (an owned world)').not.toBeNull();
    founder = await Session.open('founder', { startLocation: PLAZA });
    host = await Session.open(hostHandle, { startLocation: PLAZA, linked: hostLinks() });
    feed = await TokenSocket.open('broadcast', overlayToken);
    // ⭐ The stream is Rodney's (broadcast W7): after the restart the host's
    // Rodney still carries its phase and the program it runs — the app's
    // state rode the host's record, beside the installed list.
    const status = await said(host, 'rodney');
    expect(status, status).toMatch(new RegExp(`^stream: live — program ${showName}`));
    await feed.phase('live');
    const log = await said(host, 'rodney log');
    expect(log, log).toMatch(/^Tonight's broadcast — /);
    for (const line of expected) expect(log, log).toMatch(line);
    // …and a mark after the restart lands in the same log.
    const after = await said(host, 'rodney mark after the restart');
    expect(after, after).toMatch(new RegExp(`^Marked ${T} "after the restart"`));
    expected.push(new RegExp(`mark after the restart ${T}–${T}`));
  }, 2_400_000);

  it('step 15, the arrival half (staged) — after the restart, a second character of the welcomed account is welcomed nowhere', async () => {
    expect(newcomerHandle, 'step 8 ran').not.toBe('');
    const name = `Egret${Date.now().toString(36).slice(-4).replace(/[^a-z]/g, '')}x`;
    const second = await Session.embody(newcomerHandle, { name }, { from: 'stream' });
    extras.push(second);
    const welcome = new RegExp(`Welcome, ${name}`, 'i');
    // Two passes and the listing, a few seconds apart: no welcome anywhere.
    await sleep(3_000);
    for (let i = 0; i < 2; i++) {
      const pass = await feed.crawl();
      expect(pass.some((l) => welcome.test(l.text)), JSON.stringify(pass)).toBe(false);
      await sleep(2_000);
    }
    const listing = await said(host, 'rodney ticker');
    expect(listing, listing).not.toMatch(welcome);
    second.close();
  }, 180_000);

  it('step 15, the count half (staged) — after the restart the goal panel shows the same count; last month\'s arrival and the re-told one count nothing', async () => {
    expect(goalAfter, 'step 8\'s count half ran').toBeGreaterThanOrEqual(1);
    // The restart emptied every cache: this reading is the documents' — the
    // real newcomers, plus this month's forced twin, and NOT last month's.
    // A fresh overlay after the arrival half: the re-told arrival bumped nothing.
    const fresh = await TokenSocket.open('broadcast', overlayToken);
    try {
      await until('the goal after the restart', async () => onOverlay(fresh).goal !== null);
      expect(onOverlay(fresh)).toMatchObject({ goal: goalAfter + 1, period: utcMonth().period });
    } finally {
      fresh.close();
    }
    expect(onOverlay(feed).goal, 'the overlay open through the arrival half never moved').toBe(goalAfter + 1);
  }, 120_000);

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
    // Step 6's chat and reaction signals are both kept. The run keeps step 6's low signal thresholds to the end, so
    // later steps' staged chat (cheers relay as chat too) may honestly add more; the count is not the claim.
    const signals = entries.filter((e) => e.kind === 'signal').map((e) => JSON.stringify(e));
    expect(signals.some((e) => /chat/.test(e)), signals.join('\n')).toBe(true);
    expect(signals.some((e) => /reaction/.test(e)), signals.join('\n')).toBe(true);
    expect(entries.find((e) => e.label === 'the kiln cracks')?.rec).toEqual(expect.any(Number));
    expect((await logOverRest(overlayToken)).status).toBe(401);
    expect((await logOverRest('not-a-real-token-at-all-0000')).status).toBe(401);

    // A streamer who never broadcast has no log.
    const fresh = await Session.open(uniqueHandle('bc-fresh'), { startLocation: PLAZA });
    try {
      expectOk(await fresh.cmd('apps install rodney'));
      expectOk(await fresh.cmd(`program create bcfresh${RUN}`));
      expectOk(await fresh.cmd(`program run bcfresh${RUN}`));
      expect(await refused(fresh, 'rodney log --last')).toBe("You haven't broadcast yet — there's no log.");
    } finally {
      fresh.close();
    }
  }, 120_000);

  it('step 17 (staged) — `tools/clips --recording`: one horizontal and one 9:16 clip per clean mark, each its window; the VOD drops the widened cut; chapters on the cut timeline; human marks ranked first', async () => {
    needOnPath('python3', 'ffmpeg', 'ffprobe');
    const log = (await logOverRest(controlToken)).body as unknown as RestLog;
    expect(typeof log.startedAt).toBe('number');
    const recs = log.entries.filter((e) => e.rec !== null).map((e) => e.rec!);
    expect(recs.length).toBeGreaterThan(0);

    // The night's recording, sized to the log (a testsrc — its own running
    // timestamp burned in — with a hue that turns 36° a second; a keyframe
    // every 2 s; a tone), as OBS's .mkv.
    clipsRoot = mkdtempSync(join(tmpdir(), 'bc-clips-'));
    clipsHome = join(clipsRoot, 'home');
    obsDir = join(clipsRoot, 'obs');
    mkdirSync(obsDir, { recursive: true });
    const seconds = Math.ceil((Math.max(...recs) + log.window.forwardMs) / 1000) + 10;
    recordingFile = join(obsDir, 'night.mkv');
    sh('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', `testsrc=size=320x180:rate=25,hue=H=2*PI*t/10`,
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
      '-t', String(seconds),
      '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '50', '-keyint_min', '50', '-sc_threshold', '0', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', recordingFile,
    ]);
    writeClipsEnv();

    const ran = await clipsTool(['--recording', recordingFile]);
    expect(ran.code, ran.err).toBe(0);
    const dirs = readdirSync(obsDir).filter((d) => d.endsWith('-clips'));
    expect(dirs, 'one clips folder for the night').toHaveLength(1);
    clipsDir = join(obsDir, dirs[0]!);
    const edit = JSON.parse(readFileSync(join(clipsDir, 'edit-list.json'), 'utf8')) as EditList;
    expect(JSON.parse(readFileSync(join(clipsDir, 'log.json'), 'utf8')).entries).toHaveLength(log.entries.length);
    const recDur = durationOf(recordingFile);

    // ⭐ The cut, widened outward: it covers the whole window, by at most a keyframe each side.
    expect(edit.cuts.length).toBe(log.entries.filter((e) => e.kind === 'cut').length);
    for (const c of edit.cuts) {
      expect(c.removed, JSON.stringify(c)).not.toBeNull();
      expect(c.removed.from).toBeLessThanOrEqual(c.from);
      expect(c.removed.to).toBeGreaterThanOrEqual(c.to);
      expect(c.from - c.removed.from).toBeLessThan(2.05);
      expect(c.removed.to - c.to).toBeLessThan(2.05);
    }
    expect(edit.removedSeconds).toBeGreaterThanOrEqual((log.window.backMs + log.window.forwardMs) / 1000);

    // ⭐ Ranked: every human mark before every signal (the /showpost cut list keeps this order).
    const ranked = edit.marks.map((m) => m.kind);
    expect(ranked.length).toBe(log.entries.filter((e) => e.kind === 'mark' || e.kind === 'signal').length);
    expect(ranked.lastIndexOf('mark'), JSON.stringify(ranked)).toBeLessThan(ranked.indexOf('signal') === -1 ? Infinity : ranked.indexOf('signal'));

    // Each mark: no recording time → skipped; inside a cut → skipped; else its clip and its Short.
    const back = log.window.backMs / 1000;
    const fwd = log.window.forwardMs / 1000;
    let clipped = 0;
    for (const m of edit.marks) {
      if (m.rec === null) {
        expect(m.skipped, JSON.stringify(m)).toBe('no recording time');
        continue;
      }
      const from = Math.max(0, m.rec - back);
      const to = Math.min(recDur, m.rec + fwd);
      if (edit.removed.some((r) => from < r.to && to > r.from)) {
        expect(m.skipped, JSON.stringify(m)).toBe('overlaps a cut');
        expect(m.clip).toBeUndefined();
        continue;
      }
      expect(m.skipped, JSON.stringify(m)).toBeUndefined();
      clipped++;
      const clip = join(clipsDir, m.clip!);
      const short = join(clipsDir, m.short!);
      // The window, exactly: its length, and its first frame is the recording's at the window's start.
      expect(Math.abs(durationOf(clip) - (to - from)), m.clip).toBeLessThan(0.15);
      const first = frameAt(clip, 0);
      const same = frameDiff(first, frameAt(recordingFile, from));
      const offByOne = frameDiff(first, frameAt(recordingFile, from + 1));
      expect(same, `${m.clip} starts at ${from}`).toBeLessThan(offByOne / 3);
      // The Short: the same window, 9:16.
      expect(Math.abs(durationOf(short) - (to - from)), m.short).toBeLessThan(0.15);
      const { width, height } = sizeOf(short);
      expect(Math.abs(width / height - 9 / 16), `${m.short} is ${width}×${height}`).toBeLessThan(0.02);
    }
    expect(edit.marks.find((m) => m.label === 'the kiln cracks')?.skipped, 'pressed beside the cut').toBe('overlaps a cut');
    expect(edit.marks.find((m) => m.label === 'the clean take')?.clip, 'the clean take is clipped').toBe(
      `${String(edit.marks.find((m) => m.label === 'the clean take')!.n).padStart(2, '0')}-the-clean-take.mp4`,
    );
    expect(clipped).toBeGreaterThanOrEqual(1);
    // Nothing but what was owed: two files per clip.
    expect(readdirSync(clipsDir).filter((f) => /^\d\d-.+\.mp4$/.test(f))).toHaveLength(clipped * 2);

    // ⭐ The VOD: shorter by exactly what was removed, and the join lands on the first frame after the cut.
    const vod = join(clipsDir, 'vod.mp4');
    expect(Math.abs(durationOf(vod) - (recDur - edit.removedSeconds)), 'vod.mp4 is shorter by the cut').toBeLessThan(0.5);
    const join0 = edit.removed[0]!;
    const atJoin = frameAt(vod, join0.from + 0.02);
    expect(frameDiff(atJoin, frameAt(recordingFile, join0.to + 0.02)), 'after the join: the first frame after the cut').toBeLessThan(
      frameDiff(atJoin, frameAt(recordingFile, join0.from + 0.02)) / 3,
    );

    // ⭐ The chapters, on the cut timeline: 0:00 first; each later one where the rule puts it.
    const lines = readFileSync(join(clipsDir, 'chapters.txt'), 'utf8').trim().split('\n');
    const told = lines.map((l) => /^(\d+(?::\d\d){1,2}) (.+)$/.exec(l)).map((m) => ({ at: chapterSecs(m![1]!), label: m![2]! }));
    expect(told.map((c) => c.label)).toEqual(['Starting Soon', 'the week', 'paper']);
    expect(told[0]!.at).toBe(0);
    for (const c of told.slice(1)) {
      const entry = log.entries.find((e) => e.kind === 'chapter' && e.label === c.label)!;
      expect(entry.rec, `${c.label} has a recording time`).not.toBeNull();
      expect(Math.abs(c.at - Math.floor(onVod(entry.rec! / 1000, edit.removed))), `${c.label} on the cut timeline`).toBeLessThanOrEqual(1);
    }
    // "the week" was named inside the cut's window (step 1, pressed beside step 3's cut): it moves to the cut's start.
    const week = log.entries.find((e) => e.kind === 'chapter' && e.label === 'the week')!;
    if (edit.removed.some((r) => week.rec! / 1000 > r.from && week.rec! / 1000 < r.to)) {
      expect(told[1]!.at).toBe(Math.floor(onVod(join0.from, edit.removed)));
    }
  }, 600_000);

  it('step 18 (staged) — `tools/clips --upload` against a stand-in YouTube: the VOD with its chapters and every clip, all private; the uncut recording never', async () => {
    expect(clipsDir, 'step 17 ran').not.toBe('');
    // A missing key is refused by name.
    writeClipsEnv({ YT_CLIENT_ID: 'stand-in-client' });
    const missing = await clipsTool(['--upload']);
    expect(missing.code).toBe(2);
    expect(missing.err).toContain('has no YT_CLIENT_SECRET');

    // The stand-in: Google's token endpoint and YouTube's resumable upload.
    const grants: Array<Record<string, string>> = [];
    const uploads: Array<{ meta: { snippet: { title: string; description: string }; status: { privacyStatus: string } }; size: number; sha: string }> = [];
    const bearers: string[] = [];
    const pending = new Map<string, (typeof uploads)[number]['meta']>();
    const body = (req: IncomingMessage): Promise<Buffer> =>
      new Promise((resolve) => {
        const parts: Buffer[] = [];
        req.on('data', (d: Buffer) => parts.push(d));
        req.on('end', () => resolve(Buffer.concat(parts)));
      });
    const stub = createServer((req, res) => {
      void (async () => {
        const raw = await body(req);
        const url = new URL(req.url ?? '/', 'http://stub');
        if (req.method === 'POST' && url.pathname === '/token') {
          grants.push(Object.fromEntries(new URLSearchParams(raw.toString())));
          res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ access_token: 'stand-in-access', expires_in: 3600 }));
        } else if (req.method === 'POST' && url.pathname === '/upload/youtube/v3/videos') {
          bearers.push(req.headers.authorization ?? '');
          const id = `s${pending.size + uploads.length + 1}`;
          pending.set(id, JSON.parse(raw.toString()));
          res.writeHead(200, { location: `http://127.0.0.1:${(stub.address() as AddressInfo).port}/session/${id}` }).end();
        } else if (req.method === 'PUT' && url.pathname.startsWith('/session/')) {
          const id = url.pathname.slice('/session/'.length);
          uploads.push({ meta: pending.get(id)!, size: raw.length, sha: sha256(raw) });
          pending.delete(id);
          res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ id: `vid-${id}` }));
        } else {
          res.writeHead(404).end();
        }
      })();
    });
    await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', () => resolve()));
    try {
      writeClipsEnv({ YT_CLIENT_ID: 'stand-in-client', YT_CLIENT_SECRET: 'stand-in-secret', YT_API_BASE: `http://127.0.0.1:${(stub.address() as AddressInfo).port}` });
      // The grant a first --upload's consent would have kept (mode 600).
      const grantFile = join(clipsHome, '.config', 'saxonberg', 'youtube-upload.json');
      writeFileSync(grantFile, JSON.stringify({ refresh_token: 'stand-in-refresh' }));
      chmodSync(grantFile, 0o600);
      // /showpost's words.
      const edit = JSON.parse(readFileSync(join(clipsDir, 'edit-list.json'), 'utf8')) as EditList;
      const clean = edit.marks.find((m) => m.label === 'the clean take')!;
      writeFileSync(join(clipsDir, 'upload.json'), JSON.stringify({
        vod: { title: 'The broadcast drive — the VOD', description: 'The whole night, cuts removed.' },
        clips: { [clean.clip!]: { title: 'The clean take', description: 'A mark clear of the cut.' } },
      }));

      const sent = await clipsTool(['--upload']);
      expect(sent.code, sent.err).toBe(0);
      expect(grants, 'the cached refresh token is spent; no consent').toEqual([
        expect.objectContaining({ grant_type: 'refresh_token', refresh_token: 'stand-in-refresh', client_id: 'stand-in-client' }),
      ]);

      const clips = edit.marks.filter((m) => m.clip);
      const owed = new Map<string, string>([['vod.mp4', sha256(readFileSync(join(clipsDir, 'vod.mp4')))]]);
      for (const m of clips) {
        owed.set(m.clip!, sha256(readFileSync(join(clipsDir, m.clip!))));
        owed.set(m.short!, sha256(readFileSync(join(clipsDir, m.short!))));
      }
      expect(uploads).toHaveLength(owed.size);
      expect(new Set(bearers), 'every upload carries the access token').toEqual(new Set(['Bearer stand-in-access']));
      expect(new Set(uploads.map((u) => u.sha))).toEqual(new Set(owed.values()));
      // ⭐ Nothing public.
      for (const u of uploads) expect(u.meta.status.privacyStatus).toBe('private');
      // ⛔ The uncut recording never leaves the machine.
      const recSha = sha256(readFileSync(recordingFile));
      expect(uploads.some((u) => u.sha === recSha || u.size === statSync(recordingFile).size)).toBe(false);
      // The VOD carries upload.json's title and the chapters in its description.
      const vodUp = uploads.find((u) => u.sha === owed.get('vod.mp4'))!;
      expect(vodUp.meta.snippet.title).toBe('The broadcast drive — the VOD');
      const chapters = readFileSync(join(clipsDir, 'chapters.txt'), 'utf8').trim();
      expect(vodUp.meta.snippet.description).toBe(`The whole night, cuts removed.\n\n${chapters}`);
      expect(uploads.find((u) => u.sha === owed.get(clean.clip!))!.meta.snippet.title).toBe('The clean take');
      // A Short with no words of its own takes its clip's.
      expect(uploads.find((u) => u.sha === owed.get(clean.short!))!.meta.snippet.title).toBe('The clean take');
    } finally {
      await new Promise<void>((resolve) => stub.close(() => resolve()));
    }
  }, 300_000);
});
