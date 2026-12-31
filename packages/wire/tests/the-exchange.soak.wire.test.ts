/**
 * ⭐ **The Exchange — the soak drive** (S1, `span`): a subscription runs its
 * term with its subscriber offline. Run by the soak lane after merge; never
 * blocks one (`docs/workflow.md § No merge waits on the clock`). Its staged
 * twin is the blocking drive's step 6 plus `HasLine.purchase.test.ts`.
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

/**
 * ⭐ Everything a fresh session has been told since it arrived. The renewal is
 * tried ONCE, on the person's own act (HasLine.renewDue), and signing in ends
 * with a `look` of the harness's — so the line has been said before the
 * drive's first command, and `say` drains it away (#243).
 */
async function sinceArrival(s: Session): Promise<string> {
  const later = await s.listen(2_000).catch(() => '');
  return squash(`${s.arrival()} ${s.allFrames().map((f) => String(f.body ?? '')).join(' ')} ${later}`);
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
    const told = `${await sinceArrival(A)} ${await say(A, 'power')}`;
    expect(told).toMatch(/Your Plus subscription renewed: 10z/);
    expect(told).not.toMatch(/lapsed/);
    expect(await say(A, 'apps')).toMatch(/Plus/);
    expect(await balanceOf(A), 'one renewal, no double charge').toBe(20);
    // ⚠ A month is 124 lived jumps: room for a loaded box.
  }, 2_700_000);

  it('emptied: the next term lapses instead', async () => {
    const drew = await say(A, 'bank withdraw 20');
    expect(await balanceOf(A), `the account is empty before the month away — the teller said: ${drew}`).toBe(0);
    A.close();
    await advanceWorldClock('31 days');
    A = await Session.open(A.handle, { startLocation: BANK });
    expect(`${await sinceArrival(A)} ${await say(A, 'power')}`).toMatch(/Your Plus subscription lapsed/);
    expect(await say(A, 'apps')).toMatch(/Plus \(lapsed/);
  }, 2_700_000);
});
