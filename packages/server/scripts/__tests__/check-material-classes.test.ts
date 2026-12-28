/**
 * `lint:material-classes`, arm (d): a blank is a gap, but for the four fields a
 * material may honestly have none of (food-and-drink, owner 2026-12-27).
 */
import { describe, expect, it } from 'vitest';
import { ABSENCE_IS_THE_ANSWER, FAIR_DEFAULTS, capabilityFields, materialRows } from '../check-material-classes';
import { effectiveRow, inheritanceIndex } from '../pack-roots';

describe('what may be left out of a material row', () => {
  it('is what a mouth feels, what a hand seasons with, what freezing does to blood and what a chill does to cast iron', () => {
    expect([...ABSENCE_IS_THE_ANSWER].sort()).toEqual(['chillsTo', 'pinch', 'ruinedByFreezing', 'sensations']);
    // Each is a declared field, so arms (b) and (c) read it like any other.
    const of = [...ABSENCE_IS_THE_ANSWER].map((key) => capabilityFields().get(key));
    expect(of.sort()).toEqual(['Edibility', 'Edibility', 'Fusion', 'Fusion']);
  });

  it('⭐ and any other blank still counts', () => {
    const index = inheritanceIndex();
    const fields = capabilityFields();
    // Recounted here with nothing let off: the difference is those four and the fair defaults, and only them.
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
        if (ABSENCE_IS_THE_ANSWER.has(key) || FAIR_DEFAULTS.has(key)) letOff += 1;
      }
    }
    const counted = [...materialRows().gaps.values()].reduce((a, b) => a + b, 0);
    expect(letOff).toBeGreaterThan(0);
    expect(counted).toBe(all - letOff);
  });
});
