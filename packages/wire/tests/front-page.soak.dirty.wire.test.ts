/**
 * ⭐ **The front page — the soak drive** (front-page requirements § Soak
 * drive). The soak lane runs it after merge (`pnpm wire:soak front-page`,
 * `WIRE_SOAK=1`); `pnpm wire` / `wire:dirty` exclude `*.soak.*`.
 *
 *  S1 · span — a Speaker election on real days across a nightly restart:
 *       `floor.soak.dirty.wire.test.ts` (front-page W1 rewrote it to real
 *       days). Its staged twin is the blocking drive's steps 26–27
 *       (`front-page.dirty` step B, `floor.dirty` step 16).
 *  S2 · span, REAL days — a week of the bar's restocking: Play's lines track
 *       the board (posted, taken, re-posted), never stale for long. Every run:
 *       (a) Play — through the REAL, memoized `/api/front` — names exactly the
 *       board's open orders, highest pay first, within the memo's 15 s;
 *       (b) a carrier delivers the top order and Play drops it within the
 *       same window. Each run appends the board it saw to
 *       `.wire/front-page-soak.json`; (c) once the record spans a day, some
 *       order on the board was posted after the first sample (the keeper
 *       re-posts what was taken) — until then (c) skips, saying how long is
 *       left. Its staged twin is the blocking drive's steps 10–12
 *       (`front-page.dirty` steps A, D, E).
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import type { FrontResponse } from '@saxonberg/types';
import { Session, declareFile, uniqueHandle, plain, expectOk, hand, SERVER_URL, BANK } from '../src/harness';

export const DIRTY_REASON =
  "delivers the bar's top open order each run (the house pays a bounty) and keeps a record of the board between runs";

declareFile({
  file: 'front-page.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'saxonberg', 'panterasbox-lounge', 'eternal-city'],
  dirtyReason: DIRTY_REASON,
});

const BAR = '/world/lounge/place/bar';
const DAY_MS = 86_400_000;
/** The real route's memo (`FrontRoutes.MEMO_MS`) and a margin: Play is never staler than this. */
const STALE_MS = 20_000;
const RECORD = join(dirname(fileURLToPath(import.meta.url)), '..', '.wire', 'front-page-soak.json');
/** Each par line's good, by the gig's category word (business.yaml's exemplars). */
const PIECE: Record<string, { template: string; word: string }> = {
  ale: { template: '/world/eternal-city/merchant/thing/keg/ale-keg', word: 'keg' },
  lager: { template: '/world/eternal-city/merchant/thing/keg/lager-keg', word: 'keg' },
  gin: { template: '/world/eternal-city/merchant/thing/spirit-bottle/gin', word: 'gin' },
  vodka: { template: '/world/eternal-city/merchant/thing/spirit-bottle/vodka', word: 'vodka' },
  tonic: { template: '/world/eternal-city/grocer/thing/mixer-bottle/tonic', word: 'tonic' },
  'soda-water': { template: '/world/eternal-city/grocer/thing/mixer-bottle/soda-water', word: 'soda' },
  lime: { template: '/world/eternal-city/greengrocer/thing/produce-bag/limes', word: 'limes' },
  lemon: { template: '/world/eternal-city/greengrocer/thing/produce-bag/lemons', word: 'lemons' },
};

interface Gig {
  n: string;
  category: string;
  pay: number;
}
interface Sample {
  atMs: number;
  gigs: Gig[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The anonymous front page as a visitor gets it — the real, memoized route. */
async function front(): Promise<FrontResponse> {
  const res = await fetch(`${SERVER_URL()}/api/front`);
  expect(res.ok).toBe(true);
  return (await res.json()) as FrontResponse;
}

/** The bar's open gigs, as `job` lists them, highest pay first (the board's own order breaks ties). */
async function board(s: Session): Promise<Gig[]> {
  const listed = plain(await (await s.cmd('job')).said());
  return listed
    .split('\n')
    .map((l) => /^\s*\[(\d+)\]\s+deliver (\S+) to the receiving bench — (\d+) zorkmids/.exec(l))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ n: m[1]!, category: m[2]!, pay: Number(m[3]) }))
    .sort((a, b) => b.pay - a.pay);
}

/** Wait until Play agrees with `pays` (the top three), or fail after the memo window. */
async function playTracks(pays: number[]): Promise<FrontResponse> {
  const deadline = Date.now() + STALE_MS;
  for (;;) {
    const page = await front();
    const shown = page.play?.goods.map((o) => o.pay) ?? [];
    if (JSON.stringify(shown) === JSON.stringify(pays.slice(0, 3))) return page;
    if (Date.now() > deadline) {
      throw new Error(`Play read ${JSON.stringify(shown)} ${STALE_MS / 1000} s after the board read ${JSON.stringify(pays)}`);
    }
    await sleep(2_000);
  }
}

const readRecord = (): Sample[] => (existsSync(RECORD) ? (JSON.parse(readFileSync(RECORD, 'utf8')) as Sample[]) : []);

let carrier: Session | null = null;
const notes: string[] = [];

suite('the front page — the soak (S2)', () => {
  afterAll(() => {
    carrier?.close();
    console.log(`\n── front page soak ──\n${notes.join('\n')}\n`);
  });

  it('S2 [span] — Play tracks the bar\'s board: the open orders, a delivery dropped within the memo, re-posts over the week', async () => {
    const h = uniqueHandle('fps-soak');
    const atBank = await Session.open(h, { startLocation: BANK });
    expectOk(await atBank.cmd('bank open'));
    atBank.close();
    carrier = await Session.open(h, { startLocation: BAR });

    // (a) Play names exactly the board's open orders, highest pay first.
    const open = await board(carrier);
    const page = await playTracks(open.map((g) => g.pay));
    // `total` counts every kind of work (goods, courier runs, shifts), not the bar's board alone.
    expect(page.play?.total ?? 0).toBeGreaterThanOrEqual(open.length);
    notes.push(`(a) ${open.length} open: ${open.map((g) => `${g.category} ${g.pay}z`).join(' · ')}`);

    // (b) A carrier delivers the top order: Play drops it within the memo.
    const top = open.find((g) => PIECE[g.category]);
    if (top) {
      const piece = PIECE[top.category]!;
      let done = false;
      for (let i = 0; i < 12 && !done; i++) {
        await hand(carrier, piece.template);
        expectOk(await carrier.cmd(`put ${piece.word} on bench`));
        done = (await carrier.cmd(`job complete ${top.n}`)).status === 'ok';
      }
      expect(done, `the ${top.category} order [${top.n}] was never complete`).toBe(true);
      const after = await board(carrier);
      await playTracks(after.map((g) => g.pay));
      notes.push(`(b) delivered [${top.n}] ${top.category}; Play tracked the board within ${STALE_MS / 1000} s`);
    } else {
      notes.push(`(b) skipped — no open order this drive knows how to fill (${open.map((g) => g.category).join(', ') || 'none open'})`);
    }

    // (c) Over a day or more, the keeper re-posts what was taken: a gig number the first sample never saw.
    const record = [...readRecord(), { atMs: Date.now(), gigs: await board(carrier) }];
    mkdirSync(dirname(RECORD), { recursive: true });
    writeFileSync(RECORD, JSON.stringify(record.slice(-60), null, 2));
    const first = record[0]!;
    const span = Date.now() - first.atMs;
    if (span < DAY_MS) {
      notes.push(`(c) skipped — the record spans ${(span / 3_600_000).toFixed(1)} h of the day it needs (${record.length} sample(s))`);
      return;
    }
    const seen = new Set(first.gigs.map((g) => g.n));
    const reposted = record.slice(1).flatMap((s) => s.gigs).filter((g) => !seen.has(g.n));
    expect(reposted.length, 'no order was posted on the board in a day — Play would be showing a stale board').toBeGreaterThan(0);
    notes.push(`(c) ${reposted.length} order(s) posted since ${new Date(first.atMs).toISOString()}`);
  }, 600_000);
});
