/**
 * The pain SOAK drive — the span steps, for the soak lane after merge
 * (`pnpm wire:soak pain`). Never blocks a merge.
 *
 * S1 · a dressed puncture left alone over game days mends, and the body says
 *      *eased* once and never again (its staged twin is the blocking drive's
 *      step 16). ⚠ DRESSED: harm.md — "an open bleed does **not** self-clot —
 *      you must dress it" — so an open puncture left alone bleeds its owner
 *      out and never mends.
 * S2 · a dulled, untreated rupture: the patient feels little while the dying
 *      arc runs (its twin is the blocking step 8 plus the shipped mortality
 *      unit tests).
 *
 * ⚠ `.dirty.`: it leaves wounded test characters behind (the runner purges
 * them).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, plain, expectOk, hand, advanceWorldClock, BANK, TESTBED } from '../src/harness';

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
    // ⭐ Listened for across the whole span, not read off `assess` afterwards:
    // the line is told once, when the body next notices, and that is as
    // likely during the jump as after it (#238).
    let eased = 0;
    const stop = s.observe((frame) => {
      eased += (JSON.stringify(frame).match(/The pain has eased\./g) ?? []).length;
    });
    try {
      const bandage = await hand(s, '/stuff/thing/bandage');
      await wiz.cmd(`testharness body-wound ${s.handle} body.arm.left point 1.5`);
      expect(await painWord(s)).not.toBeNull();
      expectOk(await s.cmd(`treat --with #${bandage}`));
      // The harness's own jump: it feeds and waters whoever is in the world.
      for (let day = 0; day < 4; day++) {
        await advanceWorldClock('1 day');
        const said = plain(await (await s.cmd('assess')).said());
        console.info(`[pain soak] S1 day ${day + 1}: eased ${eased} · ${said.replace(/\s+/g, ' ').slice(0, 300)}`);
      }
      await s.listen(2_000);
    } finally {
      stop();
    }
    expect(eased).toBe(1);
    expect(await painWord(s)).toBeNull();
  }, 3 * 3600_000);

  it('S2 · a dulled, untreated rupture: little felt while the dying arc runs', async () => {
    const s = await Session.open(uniqueHandle('painsoakr'), { startLocation: BANK, wizard: true, committees: [TESTBED] });
    opened.push(s);
    const id = ((await s.query('me', { fields: 'ref' }))[0] as { stuffId: string }).stuffId;
    // ⭐ The torn organ itself, set by the patient's own eval: `body-wound` on
    // an organ only bruises it, and a blow that tears one breaks the ribs over
    // it first, whose pain would be the worst hurt (the blocking twin's step
    // 4). At its threshold, 1 — it bleeds into the cavity, undressed.
    const torn = plain(
      await (
        await s.cmd(
          `eval --parcel ${TESTBED} self.afflict({ kind: 'trauma', type: 'rupture', site: 'body.torso.liver', severity: 1, mechanism: 'blunt', bleeding: true })`,
        )
      ).said(),
    );
    expect(torn, torn).not.toMatch(/\berror:|denied/i);
    expect(plain(await (await wiz.cmd(`testharness body ${s.handle}`)).said()), 'the liver is torn').toMatch(/rupture/);
    await wiz.cmd(`testharness afflict ${s.handle} /platform/idea/Condition/metabolism/analgesia`);
    // Five game minutes at a time, for as long as the arc takes (a liver
    // bleeds a body out within the hour): never more than sore, until the
    // body goes under.
    let arc = '';
    for (let step = 0; step < 36 && !/dying|dead|unconscious|critical|serious/.test(arc); step++) {
      const word = await painWord(s);
      expect([null, 'sore'], `step ${step}: a dulled liver`).toContain(word);
      expectOk(await wiz.cmd('testharness clock-advance 5m'));
      arc = plain(await (await wiz.cmd(`assess #${id}`)).said()).toLowerCase();
      console.info(`[pain soak] S2 ${(step + 1) * 5} min: ${word ?? 'no pain'} · ${arc.replace(/\s+/g, ' ').slice(0, 300)}`);
    }
    expect(arc).toMatch(/dying|dead|unconscious|critical|serious/);
  }, 3 * 3600_000);
});
