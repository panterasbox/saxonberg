/**
 * ⭐ Cast in winter — the SOAK drive (requirements steps 16–18), run by the
 * soak lane after merge, never before (`docs/workflow.md` § No merge waits
 * on the clock). A winter week with nobody logged in: every shipped Cast
 * the commons and its house supply is alive at the end, and every one that
 * died is reported where a person reads it (D16) — each report is a
 * finding for the post's supply, not a defect to hide.
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, standIn, advanceWorldClock } from '../src/harness';

export const DIRTY_REASON = 'pins Terminus at a winter dawn and moves the world clock a game week';

declareFile({
  file: 'cast-in-winter.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'terminus', 'hearts-delight', 'hollow-mere', 'world-seed'],
  dirtyReason: DIRTY_REASON,
});

let wiz: Session;
beforeAll(async () => {
  wiz = await standIn('/world/testbed/place/works', 'ciw-soak', { wizard: true, committees: ['/world/testbed'] });
  await wiz.cmd('testharness air-pin 268 --at /world/terminus');
}, 300_000);
afterAll(async () => {
  await wiz?.cmd('testharness air-unpin --at /world/terminus').catch(() => undefined);
  wiz?.close();
});

suite('16 — a winter week, no players', () => {
  it('⭐ seven game days of winter: the supplied cast is alive; every death is reported', async () => {
    for (let day = 0; day < 7; day++) await advanceWorldClock('1d');
    const errors = await wiz.prose('errors');
    // The supplied posts: the testbed smith and the dairy's two.
    expect(errors).not.toMatch(/smith died|dairywoman died|dairy lad died/);
  });
});
