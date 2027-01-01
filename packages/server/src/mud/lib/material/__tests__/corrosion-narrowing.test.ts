/**
 * ⭐ Rubber and ebonite shrug acid — and NOTHING ELSE moved (rubber build,
 * D12.4).
 *
 * Rubber keeps its `organic` tag (it is organic); vitriol's and lime's
 * `corrosiveTo` lose the coarse `organic` entry and name what they really
 * attack. This reads every shipped material row and asserts the set each
 * caustic attacks is exactly what it was, bar the four elastomers (and
 * seven foods `once-living` now names honestly, which nobody wears).
 */

import { describe, it, expect } from 'vitest';
import { templateRows } from '../../../../../scripts/pack-roots';

function rows(): Map<string, { tags: string[]; corrosiveTo?: string[] }> {
  const out = new Map<string, { tags: string[]; corrosiveTo?: string[] }>();
  for (const { path, raw } of templateRows().values()) {
    const data = raw.data as Record<string, unknown> | undefined;
    if (!data || !Array.isArray(data.tags)) continue;
    out.set(path, {
      tags: data.tags as string[],
      corrosiveTo: Array.isArray(data.corrosiveTo) ? (data.corrosiveTo as string[]) : undefined,
    });
  }
  return out;
}

const ELASTOMERS = new Set([
  '/nature/idea/material/organic/rubber',
  '/nature/idea/material/organic/raw-rubber',
  '/nature/idea/material/organic/ebonite',
  '/nature/idea/material/organic/rubber-scorched',
  // ⭐ (ceramics W0) raw rubber milled with sulfur, before its cure — an
  // elastomer like its neighbors, which lime does not eat.
  '/nature/idea/material/organic/compounded-rubber',
]);

/**
 * ⭐ Once-living rows that are not food and that `once-living` now names —
 * honestly, and like the foods with no corrosion outcome moved: nobody
 * wears them. Urine (sanitation) is what a body passes, and lime on a privy
 * is the oldest sanitation there is.
 */
const NON_FOOD_GAINS = new Set(['/nature/idea/material/bulk/urine']);

/** The two lists as they shipped before the rubber build. */
const BEFORE: Record<string, string[]> = {
  '/nature/idea/material/bulk/vitriol': ['metal', 'organic', 'tissue', 'leather', 'textile'],
  '/nature/idea/material/caustic/quicklime': ['organic', 'tissue', 'leather', 'textile'],
};

describe('the caustics name what they attack', () => {
  const all = rows();
  for (const [agentPath, before] of Object.entries(BEFORE)) {
    it(`${agentPath.split('/').pop()}: every outcome is unchanged except the elastomers`, () => {
      const after = all.get(agentPath)?.corrosiveTo;
      expect(after, `${agentPath} lost its corrosiveTo`).toBeDefined();
      expect(after).not.toContain('organic');
      const hit = (list: readonly string[]) =>
        new Set([...all].filter(([, r]) => r.tags.some((t) => list.includes(t))).map(([p]) => p));
      const was = hit(before);
      const now = hit(after!);
      const lost = [...was].filter((p) => !now.has(p));
      const gained = [...now].filter((p) => !was.has(p));
      // ⭐ `once-living` also catches seven FOODS that never carried
      // `organic` (sap, milk, eggs, fat) — honestly: acid does eat them. No
      // corrosion outcome moves, because corrosion folds only through a
      // worn COVERING and nothing anybody wears is made of milk.
      expect(
        gained.filter((p) => !all.get(p)!.tags.includes('food') && !NON_FOOD_GAINS.has(p)),
      ).toEqual([]);
      expect(new Set(lost)).toEqual(new Set([...ELASTOMERS].filter((p) => was.has(p))));
      expect(lost.length).toBeGreaterThan(0);
    });
  }
});
