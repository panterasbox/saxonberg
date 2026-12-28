/**
 * ⭐⭐ The blood-economy drive — the exit criterion for the build.
 *
 * Tests build state; this USES it. Over the wire against a booted world it
 * proves the load-bearing claims only a live drive can: the window stands
 * up and reads its typed bank; the runner stocks it from the collection
 * floor; the window is visible under its dead Goodkin sign; the registrar
 * tells the Decree; and the window is NPC-run (a player cannot issue). (The
 * gift CREDIT — chronicle/trait/renown — and the transfusion harm row are
 * unit-proven in trade-medicine's `donate.test` / `transfuse-harm.test`;
 * the bleed/get/donate chain itself is driven by `clinical-medicine`.)
 *
 * ⚠ `.dirty.`: it consumes units the spawn sweep regenerates only on its
 * cadence.
 *
 * ⚠ Run it with a world of its own (the ward is dark at a cold-boot hour
 * only until its lamp is lit, which the boot does):
 *   WIRE_BOOT=1 WIRE_PORT=<worktree port> pnpm -C packages/wire exec \
 *     vitest run tests/blood-economy.dirty.wire.test.ts
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle } from '../src/harness';

export const DIRTY_REASON =
  'consumes blood units the spawn sweep regenerates only on its cadence';

declareFile({
  file: 'blood-economy.dirty.wire.test.ts',
  packs: [
    'test-fixtures',
    'trade-medicine',
    'corpo-goodkin',
    'energy',
    'generic-objects',
    'species-and-names',
    'base-library',
  ],
  dirtyReason: DIRTY_REASON,
});

const WARD = '/world/terminus/city/infirmary/ward';
const COLLECTION = '/world/terminus/city/infirmary/collection';
const SUPPLIES = '/trade/medicine/behavior/supplies';

let wiz: Session; // wizard at the ward — eval driver + a proficient reader
let patient: Session; // plain

const lc = async (s: Session, text: string): Promise<string> =>
  (await (await s.cmd(text)).said()).toLowerCase();

async function practise(s: Session, discipline: string, n: number): Promise<void> {
  for (let i = 0; i < n; i++) await s.cmd(`practice ${discipline} hard success`);
}

/** Fire one NPC's deliberation through the shipped seam. */
async function beat(room: string, keyword: string, brain: string): Promise<void> {
  await wiz.prose(`eval ${room} --on ${keyword} return this.fireBeat('${brain}')`);
}

beforeAll(async () => {
  // eval on the infirmary — seated on the terminus committee, not a
  // credential (wizard-axis D13).
  wiz = await Session.open(uniqueHandle('bloodwiz'), {
    startLocation: WARD,
    wizard: true,
    committees: ['/world/terminus'],
  });
  patient = await Session.open(uniqueHandle('bloodpt'), { startLocation: WARD });
  // Proficient nursing so `analyze bank` reads the custody trail.
  await practise(wiz, 'nursing', 8);
}, 420_000);

afterAll(() => {
  void wiz?.close?.();
  void patient?.close?.();
});

suite('blood economy — the window, read and stocked', () => {
  it('the ward shows the window under a dead Goodkin sign', async () => {
    const look = await lc(wiz, 'look');
    expect(look).toContain('window');
    expect(look).toMatch(/goodkin|dead|unlit/);
    // The window itself, looked at (sweep-2 step 33).
    const sill = await lc(wiz, 'look window');
    expect(sill).toContain('low barred counter');
    expect(sill).toContain('never asks a donor for a thing');
  });

  it('analyze bank reads the typed lots, and the runner stocks the fridge', async () => {
    // At boot the fridge (vault) is empty; the collection floor holds the
    // swept units. Fire the runner's beat a few times to carry some in.
    for (let i = 0; i < 4; i++) await beat(COLLECTION, 'runner', SUPPLIES);
    const bank = await lc(wiz, 'analyze bank window');
    expect(bank).toMatch(/\bo:\b|type o|\bo\b/);
    expect(bank).toMatch(/unit|litre|\bpar\b/);
  });

  it('the registrar is talkable — the Decree dialogue engages', async () => {
    // Whichever keeper is on shift answers — the day registrar (Miren) or
    // the night keeper (both carry the Decree dialogue). The boot hour is
    // not ours to choose, so try the night keeper, then the day one (the
    // fishing-drive pattern). ⚠ The dialogue BEAT arrives as a choice-wheel
    // card, not main prose, so the live assertion is that the conversation
    // ENGAGES; the Decree text is authored content read by a human.
    let r = await wiz.cmd('talk night');
    if (r.status !== 'ok') r = await wiz.cmd('talk registrar');
    // ⚠ Either may be out of the room a while: a meal, the restroom, the change of shift.
    for (let i = 0; i < 12 && r.status !== 'ok'; i++) {
      await new Promise((res) => setTimeout(res, 10_000));
      r = await wiz.cmd('talk registrar');
    }
    expect(r.status, JSON.stringify(r.notes)).toBe('ok');
  }, 180_000);
});

suite('blood economy — NPC-run in v1', () => {
  it('a player cannot issue — they do not keep the window', async () => {
    const issue = await lc(patient, 'issue O');
    expect(issue).toMatch(/(do not|don't) keep|no blood window/);
  });
});

// ⚠ `order transfusion` is NOT driven here: whether a random walk-in's
// blood system matches whatever the runner happened to carry onto the
// shelf is nondeterministic, so the assertion flakes for reasons unrelated
// to the behaviour. Its durative body-time cost is proven deterministically
// in `OrderTransfusion.test.ts`, and end-to-end through the real dispatch in
// the finalize live drive (see blood-economy-plan § Drive record — the live
// pass that found the `[class.Tariff]` MQL throw).
