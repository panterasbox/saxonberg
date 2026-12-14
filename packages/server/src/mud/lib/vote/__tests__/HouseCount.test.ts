/**
 * HouseCount — one house's count of one vote at one moment (floor D10, G6;
 * the requirements' Questions 3): the ramp, a flip restarting it (the
 * caller's `sinceS`), quorum by weight with no ramp, the carry rule at its
 * edges, and `nextCrossingS` against a brute-force scan of whole seconds.
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { HouseCount, type HouseBallot, type HouseMember } from '../HouseCount';

const DAY = 86_400;
const WEEK = 7 * DAY;
const RULE = { carryShare: 1 / 3, quorumShare: 1 / 3, buildPeriodS: WEEK };

const roll = (...members: Array<[string, number]>): HouseMember[] => members.map(([subject, scalar]) => ({ subject, scalar }));
const support = (subject: string, sinceS: number): HouseBallot => ({ subject, answer: 1, sinceS });
const oppose = (subject: string, sinceS: number): HouseBallot => ({ subject, answer: 2, sinceS });

describe('the ramp (D10)', () => {
  it('a position weighs nothing when taken, half at half the period, its whole standing after it', () => {
    const r = roll(['ann', 900], ['bob', 100]);
    const at = (atS: number): number => new HouseCount([support('ann', 0)], r, { ...RULE, atS }).support;
    expect(at(0)).toBe(0);
    expect(at(WEEK / 2)).toBeCloseTo(450);
    expect(at(WEEK)).toBe(900);
    expect(at(3 * WEEK)).toBe(900);
  });

  it('a changed answer restarts the ramp (its sinceS is the change), the same answer keeps it', () => {
    const r = roll(['ann', 600]);
    const kept = new HouseCount([support('ann', 0)], r, { ...RULE, atS: WEEK });
    const flipped = new HouseCount([oppose('ann', WEEK)], r, { ...RULE, atS: WEEK });
    expect(kept.support).toBe(600);
    expect(flipped.oppose).toBe(0);
    expect(new HouseCount([oppose('ann', WEEK)], r, { ...RULE, atS: WEEK + WEEK / 2 }).oppose).toBeCloseTo(300);
  });

  it('a zero build period weighs a position whole at once', () => {
    expect(new HouseCount([support('ann', 10)], roll(['ann', 5]), { ...RULE, buildPeriodS: 0, atS: 10 }).support).toBe(5);
  });
});

describe('quorum and the carry rule (G6; Questions 3)', () => {
  it('quorum is the scalars of everyone holding a side — no ramp, no abstention', () => {
    const r = roll(['ann', 1000], ['bob', 1000], ['cal', 1000]);
    const c = new HouseCount([support('ann', 0)], r, { ...RULE, atS: 0 });
    expect(c.total).toBe(3000);
    expect(c.present).toBe(1000);
    expect(c.support).toBe(0);
    expect(c.quorumNeeded()).toBeCloseTo(1000);
    expect(c.quorumMet()).toBe(true);
  });

  it('a ballot whose holder is off the roll weighs nothing and is not present', () => {
    const c = new HouseCount([support('ghost', 0), support('ann', 0)], roll(['ann', 10]), { ...RULE, atS: WEEK });
    expect(c.present).toBe(10);
    expect(c.rows.map((r) => r.subject)).toEqual(['ann']);
  });

  it('carries only with quorum, support over oppose, and support at a third of the house', () => {
    const r = roll(['ann', 400], ['bob', 300], ['cal', 300]);
    const full = { ...RULE, atS: 10 * WEEK };
    // support 400 ≥ 1000/3, over oppose 300, present 700 ≥ 333: carries.
    expect(new HouseCount([support('ann', 0), oppose('bob', 0)], r, full).carries()).toBe(true);
    // support equal to oppose: not over it.
    expect(new HouseCount([support('bob', 0), oppose('cal', 0)], r, full).carries()).toBe(false);
    // support exactly at the share: carries (≥).
    const edge = roll(['ann', 1], ['bob', 2]);
    expect(new HouseCount([support('ann', 0)], edge, full).carries()).toBe(true);
    // just under the share: not.
    const under = roll(['ann', 0.999], ['bob', 2.001]);
    expect(new HouseCount([support('ann', 0)], under, full).carries()).toBe(false);
  });

  it('short of quorum, nothing carries — even unopposed', () => {
    const r = roll(['ann', 100], ['bob', 900]);
    const c = new HouseCount([support('ann', 0)], r, { ...RULE, atS: 10 * WEEK });
    expect(c.quorumMet()).toBe(false);
    expect(c.carries()).toBe(false);
    expect(c.nextCrossingS()).toBeNull();
  });

  it('an empty house carries nothing, and has no quorum', () => {
    const c = new HouseCount([], [], { ...RULE, atS: 0 });
    expect(c.quorumMet()).toBe(false);
    expect(c.carries()).toBe(false);
    expect(c.nextCrossingS()).toBeNull();
  });
});

describe('nextCrossingS — the earliest whole second the count carries', () => {
  it('a lone supporter crosses when the ramp reaches a third of the house', () => {
    const r = roll(['ann', 600], ['bob', 600]);
    const c = new HouseCount([support('ann', 0)], r, { ...RULE, atS: 0 });
    // support(t) = 600 t / WEEK ≥ 400 → t = 2/3 WEEK.
    expect(c.nextCrossingS()).toBe(Math.ceil((2 / 3) * WEEK));
    expect(c.at(c.nextCrossingS()!).carries()).toBe(true);
    expect(c.at(c.nextCrossingS()! - 1).carries()).toBe(false);
  });

  it('already carrying: now', () => {
    const c = new HouseCount([support('ann', 0)], roll(['ann', 10]), { ...RULE, atS: WEEK });
    expect(c.nextCrossingS()).toBe(WEEK);
  });

  it('an opposition that outweighs for good never crosses', () => {
    const r = roll(['ann', 100], ['bob', 200]);
    expect(new HouseCount([support('ann', 0), oppose('bob', 0)], r, { ...RULE, atS: 0 }).nextCrossingS()).toBeNull();
  });

  it('⭐ agrees with a brute-force scan of every whole second', () => {
    const H = 400; // a short period so the scan is cheap
    const member = fc.record({ scalar: fc.integer({ min: 0, max: 50 }), side: fc.constantFrom(0, 1, 2), since: fc.integer({ min: 0, max: 600 }) });
    fc.assert(
      fc.property(fc.array(member, { minLength: 1, maxLength: 6 }), fc.integer({ min: 0, max: 300 }), (members, atS) => {
        const r = members.map((m, i) => ({ subject: `m${i}`, scalar: m.scalar }));
        const ballots = members.flatMap((m, i) => (m.side === 0 ? [] : [{ subject: `m${i}`, answer: m.side, sinceS: m.since }]));
        const rule = { carryShare: 1 / 3, quorumShare: 1 / 3, buildPeriodS: H, atS };
        const count = new HouseCount(ballots, r, rule);
        let brute: number | null = null;
        for (let t = atS; t <= atS + 2_000; t++) {
          if (new HouseCount(ballots, r, { ...rule, atS: t }).carries()) {
            brute = t;
            break;
          }
        }
        expect(count.nextCrossingS()).toBe(brute);
      }),
      { numRuns: 400 },
    );
  });
});
