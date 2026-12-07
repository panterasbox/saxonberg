/**
 * ⭐ **The broadcast — the soak drive** (the broadcast requirements' § Soak drive and the plan's
 * § Test & gate strategy, retired with MR !791 — at `2e37e9b92e`). The soak lane runs it after
 * merge (`pnpm wire:soak broadcast`, `WIRE_SOAK=1`); `pnpm wire` / `wire:dirty`
 * exclude `*.soak.*` in `vitest.config.ts`. Never `/build`, a review round or
 * `/finalize`.
 *
 *  S1 · span, REAL time — the month turns: the conversion goal's
 *       `stream-arrivals-month` starts again at the new month's count at the
 *       host's zone's month boundary, and last month's count is kept. Its
 *       staged twin is the blocking drive's step 15 (the count half).
 *  S2 · span, real time — a two-hour broadcast with chat and reactions at
 *       the SHIPPED signal settings: the signals that fire are COUNTED and
 *       logged. Signal tuning is a grain value (the requirements: *recorded
 *       and never blocking*) — the only assertions are sanity.
 *
 * ⚠⚠ **What a soak lane can honestly do about S1.** The goal's month is the
 * wall clock's (D8: `Date.now()` in the zone of the host's program's calendar
 * entry, else UTC) — the game clock does not move it, and no harness route
 * does either. A run sees a turn only if one happens WHILE it runs. So the
 * drive picks the zone: a month turns somewhere on Earth every hour for the
 * ~26 hours around midnight on the last day (the fixed-offset zones
 * `Etc/GMT-14` … `Etc/GMT+12`), and the drive gives its host's program the
 * zone whose turn is next. When no turn falls within
 * `BROADCAST_SOAK_MONTH_WAIT_MIN` real minutes (default 90), S1 SKIPS and says
 * when the next one is — run `pnpm wire:soak broadcast` in that window to
 * hold it. A skip is not a pass.
 *
 * ⚠ S1's "kept": no surface reads a past month, so a SECOND host whose
 * program sits an hour WEST still reads the old month after the first has
 * turned — the same documents, unchanged, prove nothing reset. The count is
 * cached per zone and month and only a new arrival bumps it, so the forced
 * rows are written BEFORE either overlay opens.
 *
 * ⚠ S2's chat is staged (`test-twitch say`) — a soak world has no audience.
 * The pattern is fixed so two runs' counts compare: a baseline line every
 * 30 s, a 12-line burst every 20 minutes, a three-laugh reaction spike every
 * 30 minutes.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  forceDocument,
  standIn,
  PLAZA,
  SERVER_URL,
  isOwnedTestWorld,
  type CapturedEnvelope,
} from '../src/harness';

export const DIRTY_REASON =
  'files stream-arrival documents dated either side of a month turn and a two-hour broadcast log ' +
  '(`documents` rows a nightly reset keeps), three programs and their stream tokens';

declareFile({
  file: 'broadcast.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

/** A run-unique suffix for staged Twitch logins, message ids and program names. */
const RUN = String(Date.now() % 1_000_000);

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** How long S1 will wait in real time for the next month turn. */
const MONTH_WAIT_MS = Number(process.env.BROADCAST_SOAK_MONTH_WAIT_MIN ?? '90') * MINUTE;

/** S2's length — the requirements' two-hour broadcast. */
const BROADCAST_MS = 2 * HOUR;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Plain, one-spaced text, as a player reads it. */
const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .trim();

async function said(s: Session, line: string): Promise<string> {
  const r = await s.cmd(line);
  expectOk(r);
  return squash(await r.said());
}

/** Poll until `ok` answers true, or fail after `ms`. */
async function until(what: string, ok: () => Promise<boolean>, ms = 15_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await ok())) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await sleep(500);
  }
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

/** An overlay socket (`?broadcast=`), recording what it hears. */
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
      ws.once('unexpected-response', (_req, res) => reject(new Error(`broadcast upgrade: ${res.statusCode}`)));
    });
    return new Overlay(ws);
  }

  /** The goal on the latest show, or nulls before the feed has read it. */
  goal(): { value: number | null; period: string | null } {
    const states = this.heard.filter((e) => e.type === 'stream-state');
    const state = (states[states.length - 1]?.state ?? {}) as {
      metrics?: Record<string, { value: number; period: string }>;
    };
    const g = state.metrics?.['stream-arrivals-month'];
    return { value: g?.value ?? null, period: g?.period ?? null };
  }

  /** Wait for the goal to be read, then return it. */
  async readGoal(ms = 30_000): Promise<{ value: number; period: string }> {
    await until('the goal on the overlay', async () => this.goal().value !== null, ms);
    return this.goal() as { value: number; period: string };
  }

  close(): void {
    this.ws.close();
  }
}

/** The raw token a `rodney token` line printed (shown once). */
async function issueToken(s: Session): Promise<string> {
  const text = await said(s, 'rodney token');
  const token = text.split(/\s+/).find((w) => /^[A-Za-z0-9_-]{40,}$/.test(w));
  expect(token, `no token in: ${text}`).toBeDefined();
  return token!;
}

/** A host with a program of their own, running in their stream's chair. */
async function hostWithProgram(tag: string, opts: { zone?: string; linked?: { twitch: string } } = {}): Promise<Session> {
  const s = await Session.open(uniqueHandle(`bcs-${tag}`), { startLocation: PLAZA, ...(opts.linked ? { linked: opts.linked } : {}) });
  const show = `bcs${tag}${RUN}`;
  expectOk(await s.cmd('apps install rodney'));
  expectOk(await s.cmd(`program create ${show}`));
  if (opts.zone) {
    // ⭐ The program's calendar entry decides the goal's month zone (D8).
    expectOk(await s.cmd(`calendar add 2027-01-02 10:00 The ${tag} hour --zone ${opts.zone} --every week --as /platform/programs/${show}`));
  }
  if (opts.linked) expectOk(await s.cmd(`program channel ${show} twitch`));
  expectOk(await s.cmd(`program run ${show}`));
  return s;
}

/** A `stream-arrival` path no account hashes to — the drive's own rows. */
const arrivalPath = (tag: string): string =>
  `/platform/stream-arrivals/${(tag + RUN).split('').map((c) => c.charCodeAt(0).toString(16)).join('').padEnd(64, '0').slice(0, 64)}`;

/** The fixed-offset IANA zone for UTC+`h` (the Etc sign is inverted). */
const etcZone = (h: number): string => (h === 0 ? 'Etc/GMT' : h > 0 ? `Etc/GMT-${h}` : `Etc/GMT+${-h}`);

/** The next month turn in the zone UTC+`h` after `now`, as an instant, and the new month's `YYYY-MM`. */
function nextTurn(h: number, now: number): { at: number; period: string } {
  const local = new Date(now + h * HOUR);
  const [y, m] = [local.getUTCFullYear(), local.getUTCMonth()];
  const ny = m === 11 ? y + 1 : y;
  const nm = (m + 1) % 12;
  return { at: Date.UTC(ny, nm, 1) - h * HOUR, period: `${ny}-${String(nm + 1).padStart(2, '0')}` };
}

/** The zone whose month turns next (at least `lead` from now): its offset, the turn and the new period. */
function soonestTurn(now: number, lead: number): { h: number; at: number; period: string } {
  let best: { h: number; at: number; period: string } | null = null;
  for (let h = -12; h <= 14; h++) {
    const t = nextTurn(h, now);
    if (t.at - now < lead) continue;
    if (!best || t.at < best.at) best = { h, ...t };
  }
  return best!;
}

/** Signals in a log's text, by kind. */
function signalsIn(log: string): { chat: number; reactions: number } {
  return {
    chat: (log.match(/\(signal: chat\b/g) ?? []).length,
    reactions: (log.match(/\(signal: reactions\b/g) ?? []).length,
  };
}

const sessions: Session[] = [];
const overlays: Overlay[] = [];

afterAll(() => {
  for (const o of overlays) o.close();
  for (const s of sessions) if (s.isOpen()) s.close();
});

// The staging routes exist only in a world the suite booted (WIRE_BOOT=1).
suite.skipIf(!isOwnedTestWorld())('broadcast — the soak drive', () => {
  beforeAll(async () => {
    await twitch('install');
  }, 60_000);

  it('S1 (span, real time) — the month turns: the goal starts again at the new month\'s count, and last month\'s is kept', async (ctx) => {
    // Three minutes of lead: the setup below must finish before the turn.
    const turn = soonestTurn(Date.now(), 3 * MINUTE);
    const waitMs = turn.at - Date.now();
    if (waitMs > MONTH_WAIT_MS) {
      console.info(
        `[broadcast soak S1] SKIPPED — the next month turn anywhere is ${new Date(turn.at).toISOString()} ` +
          `(${etcZone(turn.h)}), ${(waitMs / HOUR).toFixed(1)} h away; this run waits at most ` +
          `${MONTH_WAIT_MS / MINUTE} min. Run \`pnpm wire:soak broadcast\` within that window to hold it.`,
      );
      ctx.skip();
      return;
    }
    const zone = etcZone(turn.h);
    // An hour west, still in the old month for an hour after the turn — or none, at the last zone on Earth.
    const west = turn.h - 1 >= -12 ? etcZone(turn.h - 1) : null;
    console.info(`[broadcast soak S1] the month turns to ${turn.period} in ${zone} at ${new Date(turn.at).toISOString()}; the witness zone is ${west ?? '(none)'}`);

    // ⭐ The rows first (the count is cached per zone and month from the first read):
    // one in the OLD month half an hour before the turn, one in the NEW month
    // three hours after it — past the west zone's old month, so it is in neither
    // zone's old count and in the turning zone's new one.
    const oldAt = turn.at - 30 * MINUTE;
    const newAt = turn.at + 3 * HOUR;
    await forceDocument(arrivalPath('old'), 'stream-arrival', { at: oldAt, door: 'stream', streamAt: oldAt });
    await forceDocument(arrivalPath('new'), 'stream-arrival', { at: newAt, door: 'stream', streamAt: newAt });

    const host = await hostWithProgram('turn', { zone });
    sessions.push(host);
    const overlay = await Overlay.open(await issueToken(host));
    overlays.push(overlay);
    let witness: Overlay | null = null;
    let westHost: Session | null = null;
    if (west) {
      westHost = await hostWithProgram('west', { zone: west });
      sessions.push(westHost);
      witness = await Overlay.open(await issueToken(westHost));
      overlays.push(witness);
    }

    const before = await overlay.readGoal();
    expect(before.period, 'still the old month').not.toBe(turn.period);
    expect(before.value, 'the old month counts the row dated half an hour before the turn').toBeGreaterThanOrEqual(1);
    const witnessBefore = witness ? await witness.readGoal() : null;
    console.info(`[broadcast soak S1] before the turn: ${zone} ${before.period} = ${before.value}; ${west ?? '-'} ${witnessBefore?.period ?? '-'} = ${witnessBefore?.value ?? '-'}`);

    // Wait out the turn in real time, the hosts kept busy.
    while (Date.now() < turn.at + 5_000) {
      await sleep(Math.min(5 * MINUTE, Math.max(1_000, turn.at + 5_000 - Date.now())));
      expectOk(await host.cmd('look'));
    }

    // ⭐ A fresh overlay reads the new month: exactly the one row dated in it
    // (no real arrival comes by the door in a soak world).
    const fresh = await Overlay.open(await issueToken(host));
    overlays.push(fresh);
    const after = await fresh.readGoal();
    expect(after.period, 'the new month').toBe(turn.period);
    expect(after.value, 'the new month counts only its own row; last month\'s does not carry over').toBe(1);

    // ⭐ Last month's count is kept: the zone an hour west is still in it and
    // reads the same number from the same documents.
    if (westHost && witnessBefore) {
      const w2 = await Overlay.open(await issueToken(westHost));
      overlays.push(w2);
      const witnessAfter = await w2.readGoal();
      expect(witnessAfter, 'the old month, unchanged, an hour west').toEqual(witnessBefore);
    }

    // The overlay that was OPEN across the turn — the panel a viewer watches —
    // shows the new month too, within two minutes.
    await until('the open overlay to show the new month', async () => overlay.goal().period === turn.period, 2 * MINUTE);
    expect(overlay.goal()).toEqual({ value: 1, period: turn.period });
    console.info(`[broadcast soak S1] after the turn: ${zone} ${turn.period} = 1 (fresh and open overlays)`);
  }, MONTH_WAIT_MS + 30 * MINUTE);

  it('S2 (span, real time) — a two-hour broadcast with chat and reactions: the signals are counted and recorded', async () => {
    const login = `bcssoak${RUN}`;
    const host = await hostWithProgram('long', { linked: { twitch: login } });
    sessions.push(host);
    const overlay = await Overlay.open(await issueToken(host));
    overlays.push(overlay);
    // The overlay's read opens the host's own channel subscriptions.
    await until('the host channel subscription', async () =>
      ((await twitch('state')).subscriptions as string[]).includes('channel.chat.message'), 30_000);
    const crowd: Session[] = [];
    for (const n of ['a', 'b', 'c', 'd']) crowd.push(await standIn(PLAZA, `bcs-${n}`));
    sessions.push(...crowd);
    const [speaker, ...laughers] = crowd;

    expectOk(await host.cmd('rodney start in 1m'));
    expectOk(await host.cmd('rodney live'));
    const started = Date.now();
    let msg = 0;
    let lines = 0;
    let bursts = 0;
    let spikes = 0;
    const say = async (who: string, text: string): Promise<void> => {
      msg++;
      lines++;
      await twitch('say', { channel: login, chatter: { id: `e2e:${who}`, login: who, name: who }, text, messageId: `bcs${RUN}-${msg}` });
    };

    let nextBurst = started + 20 * MINUTE;
    let nextSpike = started + 30 * MINUTE;
    while (Date.now() - started < BROADCAST_MS) {
      await say(`bcsbase${msg % 7}${RUN}`, `chatting along ${msg}`);
      if (Date.now() >= nextBurst) {
        bursts++;
        for (let i = 0; i < 12; i++) await say(`bcsburst${i}${RUN}`, `no way ${bursts}.${i}`);
        nextBurst += 20 * MINUTE;
      }
      if (Date.now() >= nextSpike) {
        spikes++;
        expectOk(await speaker!.cmd(`say the kiln is cracking, round ${spikes}`));
        await sleep(500);
        for (const s of laughers) expectOk(await s.cmd('react laugh'));
        nextSpike += 30 * MINUTE;
      }
      await sleep(30_000);
    }

    const live = await said(host, 'rodney log');
    const counted = signalsIn(live);
    expectOk(await host.cmd('rodney end'));
    await until('the log to close', async () => /^Your last broadcast — /.test(await said(host, 'rodney log --last')), 3 * MINUTE);
    const last = await said(host, 'rodney log --last');
    const closed = signalsIn(last);
    const minutes = Math.round((Date.now() - started) / MINUTE);

    // ⭐ THE RECORD — the grain value's evidence, read by whoever tunes the thresholds.
    console.info(
      `[broadcast soak S2] ${minutes} min on air at the shipped signal settings: ` +
        `${lines} staged chat lines (${bursts} bursts of 12), ${spikes} three-laugh reaction spikes → ` +
        `${closed.chat} chat signal(s), ${closed.reactions} reaction signal(s).`,
    );

    // Sanity only — signal tuning is never blocking.
    // (A signal may still land between the read on air and the end, never fewer.)
    expect(closed.chat, 'closing the log keeps every chat signal it held on air').toBeGreaterThanOrEqual(counted.chat);
    expect(closed.reactions, 'and every reaction signal').toBeGreaterThanOrEqual(counted.reactions);
    expect(closed.chat + closed.reactions, 'no more than one signal a minute').toBeLessThanOrEqual(minutes);
    expect(last, last).toMatch(/ran \d+:\d\d:\d\d/);
  }, BROADCAST_MS + 30 * MINUTE);
});
