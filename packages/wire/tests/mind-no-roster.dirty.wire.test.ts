/**
 * ⭐ The mind drive, step 13's second half — with the roster pack ABSENT, the
 * same gift against the same lean moves nothing (the kernel holds no moral
 * reading). Boots a world of its own with every deployed pack but
 * `morality-commons`, as `tropes-no-roster.dirty.wire.test.ts` does:
 *   SAXONBERG_PACKS="$(node -e 'const p=require("./package.json");console.log(Object.keys(p.dependencies).filter(k=>k.startsWith("@saxonberg/content-")&&k!=="@saxonberg/content-morality-commons").map(k=>k.slice(19)).join(","))')" \
 *   WIRE_BOOT=1 WIRE_PORT=2034 pnpm -C packages/wire exec vitest run tests/mind-no-roster.dirty.wire.test.ts
 *
 * ⚠ `.dirty.`: it needs a world whose packs omit the roster.
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { HALL, TESTBED, Session, declareFile, expectOk, hand, plain, standIn } from '../src/harness';

export const DIRTY_REASON = 'needs a world whose packs omit the roster';

declareFile({
  file: import.meta.url,
  packs: ['platform', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

let wiz: Session;
let miser: Session;
let friend: Session;

beforeAll(async () => {
  wiz = await standIn(HALL, 'mnr-wiz', { wizard: true, committees: [TESTBED] });
  miser = await standIn(HALL, 'mnr-miser');
  friend = await standIn(HALL, 'mnr-friend');
}, 300_000);

afterAll(() => {
  for (const s of [wiz, miser, friend]) s?.close();
});

suite('mind — no roster installed', () => {
  it('step 13 — a gift against the lean still works, and the mind does not move', async () => {
    await wiz.cmd(`testharness trait ${miser.handle} generosity -40`);
    const me = await friend.query('me', { fields: 'ref' });
    const friendId = `#${String((me[0] as { stuffId?: unknown } | undefined)?.stuffId ?? '')}`;
    const lamp = await hand(miser, '/world/testbed/thing/lamp');
    expectOk(await miser.cmd(`give #${lamp} to ${friendId}`));
    const heard = plain(await miser.listen(3_000));
    expect(heard).not.toMatch(/asked nothing back|You feel unsettled/);
    const out = plain(await (await wiz.cmd(`testharness body ${miser.handle}`)).said()).replace(/&quot;/g, '"');
    const m = /"mind":(\{[^}]*\})/.exec(out);
    expect(m).toBeTruthy();
    expect((JSON.parse(m![1]!) as { pct: number }).pct).toBe(100);
  });
});
