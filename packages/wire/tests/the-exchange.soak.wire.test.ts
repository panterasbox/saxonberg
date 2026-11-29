/**
 * ⭐ **The Exchange — the soak drive** (S1, `span`): a subscription runs its
 * term with its subscriber offline. Run by the soak lane after merge; never
 * blocks one (`docs/workflow.md § No merge waits on the clock`). Its staged
 * twin is the blocking drive's step 6 plus `AetherLine.purchase.test.ts`.
 *
 *  - Funded: a game month passes offline; at login the subscription renews
 *    and settles ONCE, with the royalty paid again.
 *  - Emptied: the next term lapses instead — installed, refusing.
 *  - No double charge across the boundary.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  plain,
  advanceWorldClock,
  standIn,
  fundedAccount,
  isOwnedTestWorld,
  BANK,
} from '../src/harness';

declareFile({
  file: 'the-exchange.soak.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'exchange', 'generic-objects', 'corpo-hollis'],
});

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

async function say(s: Session, line: string, ms = 600): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(line);
  return squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
}

async function balanceOf(s: Session): Promise<number> {
  const m = /(\d+)\s*z/.exec(await say(s, 'bank balance'));
  expect(m).toBeTruthy();
  return Number(m![1]);
}

suite.skipIf(!isOwnedTestWorld())('S1 · a subscription runs its term', () => {
  let A: Session;
  beforeAll(async () => {
    A = await standIn(BANK, 'ex-soak');
    await fundedAccount(A.handle, 40, 'wire: the Exchange soak — a subscriber');
    A.close();
    A = await Session.open(A.handle, { startLocation: BANK });
  }, 300_000);
  afterAll(() => A?.close());

  it('funded: a month offline, one renewal at login', async () => {
    expect(await say(A, 'apps install testbed-plus --yes')).toMatch(/You subscribe to Plus for 10z/);
    expect(await balanceOf(A)).toBe(30);
    A.close();
    await advanceWorldClock('31 days');
    A = await Session.open(A.handle, { startLocation: BANK });
    expect(await say(A, 'apps')).toMatch(/Plus/);
    expect(await balanceOf(A), 'one renewal, no double charge').toBe(20);
    expect(await say(A, 'program')).not.toMatch(/lapsed/);
  }, 900_000);

  it('emptied: the next term lapses instead', async () => {
    await say(A, 'bank withdraw 20');
    A.close();
    await advanceWorldClock('31 days');
    A = await Session.open(A.handle, { startLocation: BANK });
    expect(await say(A, 'program')).toMatch(/Your Plus subscription lapsed/);
    expect(await say(A, 'apps')).toMatch(/Plus \(lapsed/);
  }, 900_000);
});
