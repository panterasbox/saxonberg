/**
 * ⭐ **Standing — Make and Play — the soak drive** (standing-make-play
 * requirements § Soak drive, S1–S3). The soak lane runs it after merge
 * (`pnpm wire:soak standing-make-play`, `WIRE_SOAK=1`); `pnpm wire` /
 * `wire:dirty` exclude `*.soak.*`. Never `/build`, a review round or
 * `/finalize`. Written at W13, not run.
 *
 *  S1 · span, REAL time — a real week closes on its own: at Saturday 10:00
 *       Pacific (Standing Act A.1) the armed close writes each author's draw
 *       lines and mints the vested merit pledges, with no wizard. Its staged
 *       twin is the blocking drive's step 12 (`testharness close-week`). When
 *       no close falls within `STANDING_SOAK_WEEK_WAIT_MIN` real minutes
 *       (default 90), S1 SKIPS and says when the next one is — a skip is not a
 *       pass; run it in that window to hold it.
 *  S2 · span, REAL time — two weeks pass: Make and Play standing and a debt
 *       fade at the half-life (S.2, 14 days real time); membership never
 *       fades. A first run SEEDS a subject (a merit award, a kept word, a
 *       broken one) and records it in `.wire/standing-soak.json`; a run
 *       fourteen or more days later reads it again and checks the halving.
 *       Between the two it skips, saying how long is left. Its staged twin
 *       is the fold's unit test (a 14-day half-life over two weeks).
 *  S3 · span, REAL time — a hold ends on its own: a constable's ten-minute
 *       mute from a report, nobody moving the moderation clock; eleven real
 *       minutes later the pledge mints at the next read of `standing
 *       pledges` (D14, R-E3 — no timer). Its staged twin is the blocking
 *       drive's step 9 (`testharness sanction-clock`).
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  hand,
  fundedAccount,
  APPROACH,
  EXITS,
  NOTEBOOK,
  PLAZA,
  BANK,
} from '../src/harness';

export const DIRTY_REASON =
  'waits on the real standing week, writes standing lines, pledges and a seat, and keeps a seed file between runs';

declareFile({
  file: 'standing-make-play.soak.dirty.wire.test.ts',
  packs: ['platform', 'compact-law', 'morality-commons', 'saxonberg', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const WEEK_WAIT_MS = Number(process.env.STANDING_SOAK_WEEK_WAIT_MIN ?? '90') * MINUTE;
const HALF_LIFE_MS = 14 * DAY;
const SEED = join(dirname(fileURLToPath(import.meta.url)), '..', '.wire', 'standing-soak.json');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '')
    .join('\n');

async function said(s: Session, line: string): Promise<string> {
  await s.drainProse();
  return squash(await (await s.cmd(line)).said());
}

/** A chamber's figure on bare `standing`. */
function units(standing: string, chamber: 'Play' | 'Make'): number {
  const m = new RegExp(`^${chamber} +\\w+ +([\\d,]+(?:\\.\\d+)?)`, 'm').exec(standing);
  if (!m) throw new Error(`no ${chamber} line in: ${standing}`);
  return Number(m[1]!.replace(/,/g, ''));
}
function debt(standing: string): number {
  return Number(/debt (\d+(?:\.\d+)?)/.exec(standing)?.[1] ?? '0');
}

/**
 * The next week close after `now`: Saturday 10:00 in America/Los_Angeles
 * (Standing Act A.1's shipped value).
 */
function nextClose(now: Date): Date {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  });
  // Walk forward a minute at a time from the hour (at most a week).
  const t = new Date(now);
  t.setUTCSeconds(0, 0);
  for (let i = 0; i < 7 * 24 * 60; i++) {
    t.setUTCMinutes(t.getUTCMinutes() + 1);
    const parts = Object.fromEntries(fmt.formatToParts(t).map((p) => [p.type, p.value]));
    if (parts.weekday === 'Sat' && Number(parts.hour) === 10 && Number(parts.minute) === 0) return t;
  }
  throw new Error('no Saturday 10:00 Pacific within a week');
}

const open: Session[] = [];
afterAll(() => {
  for (const s of open) if (s.isOpen()) s.close();
});

suite('standing — Make and Play: the soak drive', () => {
  it('S1 [span · real time] — a real week closes on its own: the draw lines and the vested merit pledge, with no wizard', async (ctx) => {
    const close = nextClose(new Date());
    const wait = close.getTime() - Date.now();
    if (wait > WEEK_WAIT_MS) {
      console.info(`[standing soak] S1 SKIPPED — the next week closes at ${close.toISOString()} (${Math.round(wait / MINUTE)} min away)`);
      ctx.skip();
      return;
    }
    const pm = await Session.open('founder', { startLocation: PLAZA });
    open.push(pm);
    const player = await Session.open(uniqueHandle('sms-s1'), { startLocation: PLAZA });
    open.push(player);
    expectOk(await pm.cmd('introduce'));
    expectOk(await player.cmd('introduce'));
    const award = await said(pm, `standing award make ${player.handle} 5 soak week`);
    expect(award, award).toMatch(/Awarded: 5\.00 units of Make standing/);
    // Play inside the week, so the close has buckets to draw on.
    for (const line of ['look', 'go north', 'look', 'go south']) await player.cmd(line);
    expect(units(await said(player, 'standing'), 'Make')).toBe(0);
    await sleep(wait + 3 * MINUTE);
    const after = await said(player, 'standing');
    expect(units(after, 'Make'), after).toBe(5);
    const log = await said(player, 'standing awards');
    expect(log, log).toMatch(/merit award +\S+ +5 +"soak week" · the PM · Standing Act Sched\. B\.3/);
    const pmLedger = await said(pm, 'standing --ledger --chamber make');
    expect(pmLedger, pmLedger).toMatch(/draw as (?:content author|developer)/);
  }, 4 * 60 * MINUTE);

  it('S2 [span · real time] — two weeks pass: Make, Play and a debt fade at the half-life; membership does not', async (ctx) => {
    if (!existsSync(SEED)) {
      // Seed: a subject with Make (a merit award), Play above membership (a kept word) and a debt (a broken one).
      const handle = uniqueHandle('sms-s2');
      const poster = uniqueHandle('sms-s2p');
      await fundedAccount(poster, 50, 'standing soak S2');
      const p = await Session.open(poster, { startLocation: PLAZA });
      // A fresh character has no account since the money sweep (!887); a job
      // pays into one, so the worker opens it AT the testbed bank first, as the
      // blocking drive does (`bank open` needs the bank, or its app) (#362).
      const atBank = await Session.open(handle, { startLocation: BANK });
      expect(await said(atBank, 'bank open')).toMatch(/account/i);
      atBank.close();
      const s = await Session.open(handle, { startLocation: PLAZA });
      open.push(p, s);
      for (const kept of [true, false]) {
        const book = await hand(p, NOTEBOOK);
        const before = new Set([...(await p.prose('job')).matchAll(/\[([0-9a-zA-Z_-]{6,10})\]/g)].map((m) => m[1]!));
        expectOk(await p.cmd(`job post deliver #${book} to ${APPROACH} for 3`));
        const id = [...(await p.prose('job')).matchAll(/\[([0-9a-zA-Z_-]{6,10})\]/g)].map((m) => m[1]!).find((i) => !before.has(i))!;
        expectOk(await p.cmd(`drop #${book}`));
        expectOk(await s.cmd(`job claim ${id}`));
        if (!kept) {
          expectOk(await s.cmd(`job abandon ${id}`));
          continue;
        }
        expectOk(await s.cmd(`get #${book}`));
        expectOk(await s.cmd(EXITS.plaza.approach));
        expectOk(await s.cmd(`drop #${book}`));
        expectOk(await s.cmd('job fulfill'));
        expectOk(await s.cmd(EXITS.approach.plaza));
        // Keep the refusal's words: `contract-refused` alone does not say why (#362).
        const done = await s.cmd(`job complete ${id}`);
        expect(done.status, `job complete: ${squash(await done.said())}`).toBe('ok');
      }
      const standing = await said(s, 'standing');
      mkdirSync(dirname(SEED), { recursive: true });
      writeFileSync(SEED, JSON.stringify({ handle, at: Date.now(), play: units(standing, 'Play'), make: units(standing, 'Make'), debt: debt(standing) }));
      console.info(`[standing soak] S2 SEEDED ${handle}: ${standing.replace(/\n/g, ' | ')} — read again in 14 days`);
      ctx.skip();
      return;
    }
    const seed = JSON.parse(readFileSync(SEED, 'utf8')) as { handle: string; at: number; play: number; make: number; debt: number };
    const elapsed = Date.now() - seed.at;
    if (elapsed < HALF_LIFE_MS) {
      console.info(`[standing soak] S2 SKIPPED — ${((HALF_LIFE_MS - elapsed) / DAY).toFixed(1)} days to the half-life`);
      ctx.skip();
      return;
    }
    const s = await Session.open(seed.handle, { startLocation: PLAZA });
    open.push(s);
    const standing = await said(s, 'standing');
    const factor = Math.pow(0.5, elapsed / HALF_LIFE_MS);
    // Membership (10) never fades: only what is above it decays.
    const MEMBERSHIP = 10;
    expect(units(standing, 'Play'), standing).toBeCloseTo(MEMBERSHIP + (seed.play - MEMBERSHIP) * factor, 0);
    expect(debt(standing), standing).toBeCloseTo(seed.debt * factor, 0);
    expect(units(standing, 'Play'), standing).toBeGreaterThanOrEqual(MEMBERSHIP);
  }, 30 * MINUTE);

  it('S3 [span · real time] — a hold ends on its own: its pledge mints at the next read', async () => {
    const pm = await Session.open('founder', { startLocation: PLAZA });
    open.push(pm);
    await pm.cmd('testharness sanction-clock clear');
    // A constable, staged by the seat (the blocking drive walks the guild's ad).
    const constable = await Session.open(uniqueHandle('sms-c'), { startLocation: PLAZA, accountAgeS: 86_400 });
    const speaker = await Session.open(uniqueHandle('sms-x'), { startLocation: PLAZA, accountAgeS: 86_400 });
    const reporter = await Session.open(uniqueHandle('sms-r'), { startLocation: PLAZA, accountAgeS: 86_400 });
    open.push(constable, speaker, reporter);
    expectOk(await constable.cmd('introduce'));
    // A constable is hired from the Moderators' Guild: a member first, or the
    // constabulary refuses `hiring-not-member` (moderation-go-live does the same).
    expectOk(await pm.cmd(`house appoint ${constable.handle} to member at /guild/moderators`));
    expectOk(await pm.cmd(`house appoint ${constable.handle} to constable at constabulary`));
    for (const s of [speaker, reporter, constable]) await s.cmd('chat join help');
    const words = `soak line ${Date.now() % 100000}`;
    reporter.clearCaptures();
    expectOk(await speaker.cmd(`chat help ${words}`));
    await reporter.listen(1_200).catch(() => '');
    const gutter = reporter.framesOf('speech.channel').find((f) => String(f.body ?? '').includes(words))?.meta?.frameId;
    const filed = await said(reporter, `conduct report --msg ${gutter} --rule 2`);
    const n = /entry (\d+)/.exec(filed)?.[1];
    expect(n, filed).toBeDefined();
    const book0 = await said(pm, 'standing pledges');
    expectOk(await constable.cmd(`mod mute --report ${n} --for 10m --rule 2`));
    const make0 = units(await said(constable, 'standing'), 'Make');
    await sleep(11 * MINUTE);
    const book1 = await said(pm, 'standing pledges');
    expect(book1, `${book0}\n→\n${book1}`).toMatch(/moderation/);
    // A hold's pledge settles on the holder's `standing --ledger` (or
    // `standing pledges`, or the week's close), not on bare `standing` (!890
    // W3-3/D14), so the holder reads the ledger first (#362). Whether bare
    // `standing` should settle too is the owner's call.
    await said(constable, 'standing --ledger');
    const make1 = units(await said(constable, 'standing'), 'Make');
    expect(make1, 'the pledge minted at the next read').toBe(make0 + 20);
    await constable.cmd('job quit constabulary').catch(() => undefined);
  }, 20 * MINUTE);
});
