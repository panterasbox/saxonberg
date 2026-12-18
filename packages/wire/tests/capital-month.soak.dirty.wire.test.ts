/**
 * ⭐ **The capital faucet — the soak drive** (the capital-faucet requirements' § Soak drive, retired with MR !822 —
 * at `7cc212da8d`): *"A month of broadcasts: lines across months; decay (once its rate is set) moves the figure as
 * the terms say."* The soak lane runs it after merge (`pnpm wire:soak capital-month`, `WIRE_SOAK=1`); `pnpm wire` /
 * `wire:dirty` exclude `*.soak.*`. Never `/build`, a review round or `/finalize`.
 *
 *  S1 · span, REAL time — the month turns mid-broadcast: a gift before the turn is dated on the old month's last day,
 *       a gift after it on the new month's first, both count in the Fund figure, and both read back unchanged after
 *       a restart. Its staged twins are the blocking drive's steps 3 (a minted line) and 13 (a restart).
 *  S2 · decay — **waived, not built**: the alpha terms carry no decay (the owner, 2026-12-10 — rate 1, no decay in
 *       the alpha). It stays a `todo` until a decay rate is posted.
 *
 * ⚠⚠ **Whose clock.** A ledger line is dated in the zone of the broadcast it was given during — the host program's
 * calendar entry (`getBroadcastZone`), real time, not the game clock. So, as the broadcast soak drive does, this
 * drive gives its host's program the fixed-offset zone whose month turns next (a month turns somewhere on Earth every
 * hour for the ~26 hours around midnight on the last day). When no turn falls within `CAPITAL_SOAK_MONTH_WAIT_MIN`
 * real minutes (default 90), S1 SKIPS and says when the next one is — run `pnpm wire:soak capital-month` in that
 * window to hold it. A skip is not a pass.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import WebSocket from 'ws';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  restartWorld,
  forceDocument,
  PLAZA,
  SERVER_URL,
  isOwnedTestWorld,
} from '../src/harness';

export const DIRTY_REASON =
  'writes capital ledger lines (a kept collection the nightly reset never touches), posts the alpha terms if they ' +
  'are not posted, and rewrites the Twitch capital split row with a run channel';

declareFile({
  file: 'capital-month.soak.dirty.wire.test.ts',
  packs: ['platform', 'compact-law', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

const RUN = String(Date.now() % 1_000_000);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const MONTH_WAIT_MS = Number(process.env.CAPITAL_SOAK_MONTH_WAIT_MIN ?? '90') * MINUTE;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

async function post(route: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`${SERVER_URL()}${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const out = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(`${route} failed (${res.status}): ${JSON.stringify(out)}`);
  return out;
}

const twitch = (op: string, spec: Record<string, unknown> = {}) => post('/auth/test-twitch', { op, ...spec });
const linkedId = (handle: string): string => `e2e:${handle.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'default'}`;

async function until(what: string, ok: () => Promise<boolean>, ms = 30_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await ok())) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await sleep(500);
  }
}

async function said(s: Session, line: string): Promise<string> {
  return squash(await (await s.cmd(line)).said());
}

async function fundUnits(s: Session): Promise<number> {
  const out = await said(s, 'standing');
  const m = /^Fund +\w+ +(\d+(?:\.\d+)?)$/m.exec(out);
  if (!m) throw new Error(`no Fund line in: ${out}`);
  return Number(m[1]);
}

/** The fixed-offset IANA zone for UTC+`h` (the Etc sign is inverted). */
const etcZone = (h: number): string => (h === 0 ? 'Etc/GMT' : h > 0 ? `Etc/GMT-${h}` : `Etc/GMT+${-h}`);

/** The next month turn in UTC+`h` after `now`: the instant, the old month's last day and the new month's first. */
function nextTurn(h: number, now: number): { at: number; lastDay: string; firstDay: string } {
  const local = new Date(now + h * HOUR);
  const [y, m] = [local.getUTCFullYear(), local.getUTCMonth()];
  const ny = m === 11 ? y + 1 : y;
  const nm = (m + 1) % 12;
  const at = Date.UTC(ny, nm, 1) - h * HOUR;
  const last = new Date(Date.UTC(ny, nm, 1) - 1);
  const ymd = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  return { at, lastDay: ymd(last), firstDay: `${ny}-${String(nm + 1).padStart(2, '0')}-01` };
}

/** The zone whose month turns next, at least `lead` from now. */
function soonestTurn(now: number, lead: number): { h: number; at: number; lastDay: string; firstDay: string } {
  let best: { h: number; at: number; lastDay: string; firstDay: string } | null = null;
  for (let h = -12; h <= 14; h++) {
    const t = nextTurn(h, now);
    if (t.at - now < lead) continue;
    if (!best || t.at < best.at) best = { h, ...t };
  }
  return best!;
}

/** The Twitch split row as the platform pack ships it, with the run's receiving channel (the blocking drive's F4). */
function twitchSplit(channel: string): Record<string, unknown> {
  const per = { '1000': 4.99, '2000': 9.99, '3000': 24.99 };
  const words = 'paid {{ paid }} on Twitch · Twitch kept {{ kept }} · {{ net }} reached the project';
  return {
    service: 'twitch',
    channel,
    effective: [
      {
        from: '2026-01-01',
        products: {
          sub: { prices: per, kept: 0.5, label: 'sub (tier {{ tierWord }})', words },
          gift: { prices: per, kept: 0.5, label: '{{ count }} gift sub{% if count != 1 %}s{% endif %} (tier {{ tierWord }})', words },
          bits: { netEach: 0.01, label: '{{ count }} bits', held: '{{ count }} bits on Twitch', words: '{{ net }} reached the project (Twitch pays a cent a bit)' },
          prime: { netEach: 2.5, label: 'Prime sub', words: 'Twitch paid {{ net }} for it (Prime Gaming) · held by Twitch, counts for nobody' },
        },
      },
    ],
  };
}

const sessions: Session[] = [];
let overlay: WebSocket | null = null;

afterAll(() => {
  overlay?.close();
  for (const s of sessions) if (s.isOpen()) s.close();
});

// The staging routes exist only in a world the suite booted (WIRE_BOOT=1).
suite.skipIf(!isOwnedTestWorld())('capital month — the soak drive', () => {
  it('S1 (span, real time) — lines either side of a month turn: dated in their months, both counted, both kept across a restart', async (ctx) => {
    // Four minutes of lead: the setup below must finish before the turn.
    const turn = soonestTurn(Date.now(), 4 * MINUTE);
    const waitMs = turn.at - Date.now();
    if (waitMs > MONTH_WAIT_MS) {
      console.info(
        `[capital soak S1] SKIPPED — the next month turn anywhere is ${new Date(turn.at).toISOString()} ` +
          `(${etcZone(turn.h)}), ${(waitMs / HOUR).toFixed(1)} h away; this run waits at most ` +
          `${MONTH_WAIT_MS / MINUTE} min. Run \`pnpm wire:soak capital-month\` within that window to hold it.`,
      );
      ctx.skip();
      return;
    }
    const zone = etcZone(turn.h);
    console.info(`[capital soak S1] the month turns in ${zone} at ${new Date(turn.at).toISOString()} (${turn.lastDay} → ${turn.firstDay})`);

    // The terms in effect: post them, or find them already posted on a used database.
    const founder = await Session.open('founder', { startLocation: PLAZA });
    sessions.push(founder);
    const posted = await said(founder, 'standing post fund');
    expect(posted).toMatch(/^Posted: the alpha capital terms|^The draft hasn't changed since version \d+ was posted/);

    // A host on air, whose program is dated in the turning zone, receiving Twitch support.
    await twitch('install');
    const hostLogin = `cmhost${RUN}`;
    const host = await Session.open(uniqueHandle('cm-host'), { startLocation: PLAZA, linked: { twitch: hostLogin } });
    sessions.push(host);
    const show = `cmshow${RUN}`;
    expectOk(await host.cmd('apps install rodney'));
    expectOk(await host.cmd(`program create ${show}`));
    expectOk(await host.cmd(`calendar add 2027-01-02 10:00 The month hour --zone ${zone} --every week --as /platform/programs/${show}`));
    expectOk(await host.cmd(`program channel ${show} twitch`));
    expectOk(await host.cmd(`program run ${show}`));
    const tokenLine = plain(await (await host.cmd('rodney token')).said());
    const token = tokenLine.split(/\s+/).find((w) => /^[A-Za-z0-9_-]{40,}$/.test(w));
    expect(token, `no token in: ${tokenLine}`).toBeDefined();
    overlay = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/?broadcast=${encodeURIComponent(token!)}`);
    await new Promise<void>((resolve, reject) => {
      overlay!.once('open', () => resolve());
      overlay!.once('error', reject);
    });
    await until('the host channel reads', async () => ((await twitch('state')).subscriptions as string[]).includes('channel.chat.message'), 60_000);
    await forceDocument('/compact/executive/organization/capital/splits/twitch', 'capital-split', twitchSplit(hostLogin));
    expectOk(await host.cmd('rodney start in 1m'));

    const fanHandle = uniqueHandle('cm-fan');
    const fanLogin = `cmfan${RUN}`;
    const fan = await Session.embody(fanHandle, { name: `Maren${RUN.slice(-2).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!)}` }, { linked: { twitch: fanLogin } });
    sessions.push(fan);
    const cheer = (bits: number) =>
      twitch('support', { channel: hostLogin, notice: 'cheer', chatter: { id: linkedId(fanHandle), login: fanLogin, name: fanLogin }, bits });

    // Before the turn: 100 bits, dated on the old month's last day.
    expect(Date.now()).toBeLessThan(turn.at - MINUTE);
    await cheer(100);
    await until('the old month line', async () => (await said(fan, 'standing --ledger')).includes('100 bits'));
    expect(await said(fan, 'standing --ledger')).toMatch(new RegExp(`#f-\\d{4} ${turn.lastDay} .+ · 100 bits .* → 1\\.00 unit`));

    // The month turns (real time); then 200 bits, dated on the new month's first day.
    const wait = turn.at - Date.now() + MINUTE;
    console.info(`[capital soak S1] waiting ${(wait / MINUTE).toFixed(1)} min for the turn`);
    while (Date.now() < turn.at + MINUTE) {
      await sleep(Math.min(5 * MINUTE, turn.at + MINUTE - Date.now()));
      // Keep the sessions alive across a long wait.
      await fan.cmd('standing');
      await host.cmd('rodney ticker');
    }
    await cheer(200);
    await until('the new month line', async () => (await said(fan, 'standing --ledger')).includes('200 bits'));
    const ledger = await said(fan, 'standing --ledger');
    expect(ledger).toMatch(new RegExp(`#f-\\d{4} ${turn.firstDay} .+ · 200 bits .* → 2\\.00 units`));
    expect(ledger).toMatch(new RegExp(`#f-\\d{4} ${turn.lastDay} .+ · 100 bits`));
    // Both months count, at rate 1, with no decay (the alpha terms have none).
    expect(await fundUnits(fan)).toBe(3);

    // A restart: both lines, their days and the figure read back unchanged.
    overlay.close();
    overlay = null;
    for (const s of sessions) if (s.isOpen()) s.close();
    sessions.length = 0;
    await restartWorld();
    const back = await Session.open(fanHandle, { startLocation: PLAZA, linked: { twitch: fanLogin } });
    sessions.push(back);
    expect(await said(back, 'standing --ledger')).toBe(ledger);
    expect(await fundUnits(back)).toBe(3);
  }, MONTH_WAIT_MS + 30 * MINUTE);

  it.todo('S2 — decay moves the figure as the terms say (waived: the alpha terms carry no decay — the owner, 2026-12-10)');
});
