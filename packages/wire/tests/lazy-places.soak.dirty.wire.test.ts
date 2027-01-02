/**
 * ⭐ **Lazy places — the soak drive** (requirements § Soak drive, its two span
 * steps). The soak lane runs it after merge (`pnpm wire:soak lazy-places`);
 * `pnpm wire` and `wire:dirty` leave every `*.soak.*` out.
 *
 *  S1 · a week at Dave's Bar with nobody near: its orders, its wages and its
 *       stock move, though no place around it stands. Staged twin: the blocking
 *       drive's step 2.
 *  S2 · places let go and brought back over several days lose nothing they
 *       should keep. Staged twin: the blocking drive's step 11.
 *
 * ⚠ `.dirty.`: the week is spent, and a kept place is left with something in it.
 */

import { afterAll, describe as suite, expect, it } from 'vitest';
import {
  BANK,
  LOCKERS,
  HALL,
  NOTEBOOK,
  PLAZA,
  SERVER_URL,
  Session,
  TESTBED,
  advanceWorldClock,
  declareFile,
  evict,
  expectOk,
  hand,
  isOwnedTestWorld,
  plain,
  stage,
  storedRows,
  uniqueHandle,
} from '../src/harness';

export const DIRTY_REASON = 'spends eight game days of the bar’s trade and leaves a notebook in a hall locker';

declareFile({
  file: 'lazy-places.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'panterasbox-lounge', 'eternal-city'],
  dirtyReason: DIRTY_REASON,
});

const BAR = '/world/lounge/place/bar';
const HOUSE = '/world/lounge/idea/business';
const NEXT_DOOR = ['/world/lounge/place/restroom', '/world/lounge/place/lounge'];
const DAY = 24;

const record: string[] = [];
const open: Session[] = [];

/** The bar's trade on the books: what it has ordered, and the wages paid out of its account. */
function books(): { orders: number; wages: number } {
  const mine = storedRows('bank_accounts', { owner: HOUSE }).map((a) => String(a.accountId ?? a._id));
  return {
    orders: storedRows('contracts', { 'issuer.templatePath': HOUSE }).length,
    wages: storedRows('bank_ledger', { category: 'wages' }).filter((leg) => mine.length === 0 || mine.includes(String(leg.from))).length,
  };
}

async function standing(paths: readonly string[]): Promise<string[]> {
  const founder = await Session.open('founder', { startLocation: PLAZA, wizard: true, committees: [TESTBED] });
  try {
    const said = plain(
      await (await founder.cmd(`eval --parcel ${TESTBED} return JSON.stringify(${JSON.stringify(paths)}.filter((p) => StuffApi.findAllByTemplatePath(p).length > 0))`)).said(),
    ).replace(/\\"/g, '"');
    return JSON.parse(/\[[^\]]*\]/.exec(said)?.[0] ?? 'null') as string[];
  } finally {
    founder.close();
  }
}

const front = async (): Promise<string> => (await fetch(`${SERVER_URL()}/api/front`)).text();

suite.skipIf(!isOwnedTestWorld())('lazy places — the soak', () => {
  afterAll(() => {
    for (const s of open) s.close();
    // eslint-disable-next-line no-console -- the drive's own record
    console.log(`\n[lazy places, soak] record:\n${record.map((l) => `  · ${l}`).join('\n')}`);
  });

  it('S1 · [span] a week at Dave’s Bar with nobody near: orders, wages and stock move as before', async () => {
    expect(await front()).toMatch(/Dave's Bar/);
    const before = books();
    for (let day = 1; day <= 7; day++) {
      await advanceWorldClock(`${DAY} hours`);
      record.push(`day ${day}: ${JSON.stringify(books())}`);
    }
    const after = books();
    expect(after.wages, 'a week of shifts was paid').toBeGreaterThan(before.wages);
    expect(after.orders, 'the keeper ordered stock').toBeGreaterThan(before.orders);
    expect(await standing([BAR])).toEqual([BAR]);
    // Nobody went to the restroom, and the week did not stand it.
    expect(await standing(NEXT_DOOR.slice(0, 1))).toEqual([]);
  }, 3_600_000);

  it('S2 · [span] a place let go and brought back, day after day, keeps what it should', async () => {
    const keeper = uniqueHandle('lps-keep');
    const s = await Session.open(keeper, { startLocation: HALL });
    const book = await hand(s, NOTEBOOK);
    expectOk(await s.cmd(`put #${book} in lockers`));
    const inside = async (who: Session): Promise<string> => plain(await who.prose('look lockers')).replace(/\s+/g, ' ');
    const before = await inside(s);
    expect(before).toMatch(/notebook|book/i);
    s.close();
    for (let day = 1; day <= 4; day++) {
      await advanceWorldClock(`${DAY} hours`);
      const gone = await evict(HALL).catch((err: unknown) => ({ held: String(err), culled: 0 }));
      record.push(`day ${day}: the hall ${gone.held === null ? `went, ${gone.culled} things with it` : `stayed: ${gone.held}`}`);
      await stage(HALL);
      await stage(BANK);
    }
    const back = await Session.open(keeper, { startLocation: HALL });
    open.push(back);
    expect(await standing([LOCKERS])).toEqual([LOCKERS]);
    expect(await inside(back)).toMatch(/notebook|book/i);
  }, 3_600_000);
});
