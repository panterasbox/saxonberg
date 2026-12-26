/**
 * ⭐ **Sweep 2 — the foundation, the blocking drive** (the steps no shipped
 * drive asserts, by the requirements' own numbers). Every wave adds its own;
 * W6b's:
 *
 * - step 9 — a group changes after a member signed out: nothing errors (#265);
 * - step 10 — a hand on shift signs out: off shift on return, the wage posted
 *   to the moment they left and not an hour more;
 * - step 10, the death — a hand dies on shift: the wage is paid to the death,
 *   once, however often the dead come back;
 * - step 30 — a teleport within your extent.
 *
 * People: the founder (who funds the testbed bank), P (the bank's officer, on
 * the testbed committee), B (its teller), C (nobody's member until step 9).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2019 npx vitest run tests/sweep-2.dirty.wire.test.ts`.
 */

import { readFileSync } from 'fs';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  arrive,
  advanceWorldClock,
  BANK,
  TESTBED,
  BANK_BUSINESS,
} from '../src/harness';
import type { CommandResult } from '../src/harness';
import { WIRE_LOG } from '../src/runner/boot';

export const DIRTY_REASON =
  'appropriates fifty from the treasury to the testbed bank and pays two shifts from it, hires a teller, ' +
  'kills a character and moves the world clock';

declareFile({
  file: 'sweep-2.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'saxonberg'],
  dirtyReason: DIRTY_REASON,
});

let founder: Session;
let p: Session;
let b: Session;
let c: Session;
const bName = uniqueHandle('s2-b');
const cName = uniqueHandle('s2-c');

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  return { r, text: squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`) };
}

/** Sign out and wait for the leaving to land (the body saved and gone). */
async function signOut(s: Session): Promise<void> {
  s.close();
  await new Promise((res) => setTimeout(res, 3_000));
}

/** What the house has paid out in wages, as its officer reads it. */
async function wagesPaid(): Promise<number> {
  const { r, text } = await say(p, 'house pnl');
  expectOk(r);
  const m = /wages?: \D*?(\d+(?:\.\d+)?)/i.exec(text);
  return m ? Number(m[1]) : 0;
}

/** What the server has logged since `from` that a teardown must never cause. */
function trouble(from: number): string[] {
  return readFileSync(WIRE_LOG, 'utf8')
    .slice(from)
    .split('\n')
    .filter((l) => /change listener threw|could not re-read groups|the leaving settle failed|did not settle/.test(l));
}
const logEnd = (): number => readFileSync(WIRE_LOG, 'utf8').length;

describe('sweep 2 — the foundation, driven', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { startLocation: BANK, wizard: true, committees: [TESTBED] });
    p = await Session.open(uniqueHandle('s2-p'), { startLocation: BANK, committees: [TESTBED] });
    b = await Session.open(bName, { startLocation: BANK });
    c = await Session.open(cName, { startLocation: BANK });
    for (const x of [p, b, c]) await say(x, 'introduce');
    await arrive(b);
    expect((await say(b, 'bank open')).text).toMatch(/account/i);
    expectOk((await say(p, `house appoint me to officer at ${BANK_BUSINESS}`)).r);
    expectOk((await say(p, `house appoint ${bName} to teller at ${BANK_BUSINESS}`)).r);
    expectOk((await say(founder, `treasury appropriate 50 to ${BANK_BUSINESS}`)).r);
  });

  afterAll(async () => {
    for (const s of [founder, p, b, c]) s?.close();
  });

  it('step 9 [instant] — a member signs out, then the group changes: nothing errors (#265)', async () => {
    expect((await say(p, 'group make tellers')).text).toMatch(/You made the group/);
    expect((await say(p, `group add tellers ${bName}`)).text.toLowerCase()).toContain('is now a member of tellers');
    // B's next session listens to the group; then B goes.
    await signOut(b);
    b = await Session.open(bName, { startLocation: BANK });
    expect((await say(b, 'group list')).text).toContain('/groups/tellers');
    await signOut(b);
    const from = logEnd();
    const added = await say(p, `group add tellers ${cName}`);
    expectOk(added.r);
    expect(added.text.toLowerCase(), added.text).toContain('is now a member of tellers');
    await new Promise((res) => setTimeout(res, 1_000));
    expect(trouble(from)).toEqual([]);
    b = await Session.open(bName, { startLocation: BANK });
  }, 120_000);

  it('step 10 [short] — a hand on shift signs out: off shift on return, paid to the moment they left', async () => {
    const from = logEnd();
    const before = await wagesPaid();
    const on = await say(b, 'clock on');
    expect(on.text, on.text).toContain('You clock on at the testbed bank.');
    await advanceWorldClock('2 hours');
    await signOut(b);
    const atLeaving = await wagesPaid();
    expect(atLeaving, `wages ${before} → ${atLeaving}`).toBeGreaterThan(before);
    // Five hours nobody stood there.
    await advanceWorldClock('5 hours');
    b = await Session.open(bName, { startLocation: BANK });
    const off = await say(b, 'clock off');
    expect(off.text, off.text).not.toContain('You clock off');
    expect(await wagesPaid(), 'the absence is not paid').toBe(atLeaving);
    expect(trouble(from)).toEqual([]);
  }, 420_000);

  it('step 10, the death [staged] — a hand dies on shift: paid to the death, once', async () => {
    const from = logEnd();
    const before = await wagesPaid();
    const on = await say(b, 'clock on');
    expect(on.text, on.text).toContain('You clock on at the testbed bank.');
    await advanceWorldClock('1 hour');
    const staged = await say(founder, `testharness body-dying ${bName} asphyxiation`);
    expect(staged.text, staged.text).toMatch(/is dying of/);
    await advanceWorldClock('1 hour');
    await new Promise((res) => setTimeout(res, 4_000));
    const atDeath = await wagesPaid();
    expect(atDeath, `wages ${before} → ${atDeath}`).toBeGreaterThan(before);
    // Dead, signed out and back twice: each return stands the record up.
    for (let i = 0; i < 2; i++) {
      await signOut(b);
      await advanceWorldClock('1 hour');
      b = await Session.open(bName, { startLocation: BANK });
      await say(b, 'look');
    }
    expect(await wagesPaid(), 'the time dead is not paid').toBe(atDeath);
    expect(trouble(from)).toEqual([]);
  }, 600_000);

  it('step 30 [instant] — a teleport within your extent works as shipped', async () => {
    await say(founder, 'goto /world/testbed/place/market', 1_500);
    const look = await say(founder, 'look');
    expect(look.text, look.text).toMatch(/market/i);
  }, 60_000);
});
