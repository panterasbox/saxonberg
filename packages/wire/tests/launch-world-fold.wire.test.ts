/**
 * The launch-world fold, in a test world (launch-world-fold drive steps 1–2).
 *
 * Ten placeholder packs folded into `test-fixtures`. Step 1: a test world
 * naming only `test-fixtures` (and the platform) loads a Terminus room, a
 * Rejection room and a Newbie-Wilds room at their old paths, and a body
 * stood in each can `look`. Step 2: Gus is at his crossing and dressed (his
 * class ships with the pack now), and the Moderators' Guild and the show's
 * business rows load.
 *
 * ⚠ It names placeholder paths on purpose: walking them is the claim.
 * Runs twice on one world: nothing here is consumed.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import { Session, declareFile, isOwnedTestWorld, standIn } from '@saxonberg/wire/harness';

declareFile({ file: 'launch-world-fold.wire.test.ts', packs: ['platform', 'test-fixtures'] });

const squash = (t: string): string => t.replace(/\s+/g, ' ').trim();

const CROSSING = '/world/terminus/city/university-avenue/place/crossing';
const CLAIMS_OFFICE = '/world/terminus/hills/rejection/place/claims-office';
const WILDS_HUB = '/world/newbie-wilds/crossroads/hub';

const open: Session[] = [];
afterAll(() => {
  for (const s of open) s.close();
});

async function at(place: string): Promise<Session> {
  const s = await standIn(place, 'fold');
  open.push(s);
  return s;
}

suite.skipIf(!isOwnedTestWorld())('the folded rows load at their old paths (steps 1–2)', () => {
  it('step 1: a Terminus room, a Rejection room and a Newbie-Wilds room each answer a look', async () => {
    for (const place of [CROSSING, CLAIMS_OFFICE, WILDS_HUB]) {
      const s = await at(place);
      const look = squash(await s.prose('look'));
      expect(look.length, place).toBeGreaterThan(0);
      expect(look, place).not.toMatch(/no such|not found|undefined|\/world\//i);
      s.close();
    }
  });

  it('step 2: Gus is at the crossing, and dressed', async () => {
    const s = await at(CROSSING);
    // Unintroduced, he reads as his role: "a crossing guard".
    expect(squash(await s.prose('look'))).toMatch(/crossing guard/i);
    const gus = squash(await s.prose('look guard'));
    expect(gus).toMatch(/hi-vis vest/i);
    s.close();
  });

  it("step 2: the Moderators' Guild loads (its ad cites it); the show's business is hiring step 14's", async () => {
    const s = await at(CROSSING);
    const ad = squash(await s.prose('job ad /world/terminus/ads/moderators-guild'));
    expect(ad).toMatch(/Moderators/i);
    s.close();
  });
});
