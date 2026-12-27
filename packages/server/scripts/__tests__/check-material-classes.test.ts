/**
 * `lint:material-classes`, arm (d): a blank is a gap, but for the two fields a
 * material may honestly have none of (food-and-drink, owner 2026-12-27).
 */
import { describe, expect, it } from 'vitest';
import { ABSENCE_IS_THE_ANSWER, capabilityFields, materialRows } from '../check-material-classes';
import { effectiveRow, inheritanceIndex } from '../pack-roots';

describe('what may be left out of a material row', () => {
  it('is exactly what a mouth feels and what a hand seasons with', () => {
    expect([...ABSENCE_IS_THE_ANSWER].sort()).toEqual(['pinch', 'sensations']);
    // Both are fields of a food, so arms (b) and (c) read them like any other.
    for (const key of ABSENCE_IS_THE_ANSWER) expect(capabilityFields().get(key)).toBe('Edibility');
  });

  it('⭐ and any other blank still counts', () => {
    const index = inheritanceIndex();
    const fields = capabilityFields();
    // Recounted here with nothing let off: the difference is the two fields, and only them.
    let all = 0;
    let letOff = 0;
    for (const [path, row] of index.rows) {
      if (!path.includes('/idea/material/') || row.pack === 'kernel') continue;
      if ((row.raw as { abstract?: unknown }).abstract === true) continue;
      const eff = effectiveRow(path, index.rows);
      if (!eff.class) continue;
      const declared = index.rules(eff.class);
      for (const [key, cap] of fields) {
        if (cap === 'Radioactivity' || cap === 'Muscle' || !declared.has(key) || key in eff.data) continue;
        all += 1;
        if (ABSENCE_IS_THE_ANSWER.has(key)) letOff += 1;
      }
    }
    const counted = [...materialRows().gaps.values()].reduce((a, b) => a + b, 0);
    expect(letOff).toBeGreaterThan(0);
    expect(counted).toBe(all - letOff);
  });
});
