/**
 * The pain SOAK drive — the span steps, for the soak lane after merge
 * (`pnpm wire:soak pain`). Never blocks a merge.
 *
 * S1 · a puncture left alone over game days steps down and says *eased*
 *      once (its staged twin is the blocking drive's step 16).
 * S2 · a dulled, untreated rupture over a game day: the patient feels little
 *      while the dying arc runs (its twin is the blocking step 8 plus the
 *      shipped mortality unit tests).
 *
 * ⚠ `.dirty.`: it leaves wounded test characters behind (the runner purges
 * them).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, plain, expectOk, BANK } from '../src/harness';

export const DIRTY_REASON = 'leaves wounded test characters behind (the runner purges them)';

declareFile({
  file: 'pain.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'trade-medicine', 'species-and-names'],
  dirtyReason: DIRTY_REASON,
});

const SOAK = process.env.WIRE_SOAK === '1';
let wiz: Session;
const opened: Session[] = [];

async function painWord(s: Session): Promise<string | null> {
  const rows = await s.query('me', { fields: ['bodyState'] });
  return (rows[0] as { bodyState?: { pain?: string } } | undefined)?.bodyState?.pain ?? null;
}

suite.skipIf(!SOAK)('pain — the soak drive', () => {
  beforeAll(async () => {
    wiz = await Session.open('founder', { startLocation: BANK, wizard: true });
    opened.push(wiz);
  }, 300_000);
  afterAll(() => {
    for (const s of opened) s.close();
  });

  it('S1 · a puncture left alone mends over days, and the body says eased once', async () => {
    const s = await Session.open(uniqueHandle('painsoak'), { startLocation: BANK });
    opened.push(s);
    await wiz.cmd(`testharness body-wound ${s.handle} body.arm.left point 1.5`);
    expect(await painWord(s)).not.toBeNull();
    let heard = '';
    for (let day = 0; day < 4; day++) {
      expectOk(await wiz.cmd('testharness clock-advance 24h'));
      heard += plain(await (await s.cmd('assess')).said());
    }
    expect((heard.match(/The pain has eased\./g) ?? []).length).toBe(1);
    expect(await painWord(s)).toBeNull();
  }, 3 * 3600_000);

  it('S2 · a dulled, untreated rupture: little felt while the dying arc runs', async () => {
    const s = await Session.open(uniqueHandle('painsoakr'), { startLocation: BANK });
    opened.push(s);
    await wiz.cmd(`testharness body-wound ${s.handle} body.torso.liver blunt 1.4`);
    await wiz.cmd(`testharness afflict ${s.handle} /platform/idea/Condition/metabolism/analgesia`);
    const word = await painWord(s);
    expect(word === null || word === 'sore').toBe(true);
    expectOk(await wiz.cmd('testharness clock-advance 24h'));
    const assess = plain(await (await s.cmd('assess')).said()).toLowerCase();
    console.info(`[pain soak] S2 after a day: ${assess.slice(0, 600)}`);
    expect(assess).toMatch(/dying|dead|unconscious|critical|serious/);
  }, 3 * 3600_000);
});
