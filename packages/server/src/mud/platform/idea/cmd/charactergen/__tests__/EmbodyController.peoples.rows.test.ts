/**
 * ⭐ idea-rows (the owner's ruling, 2026-12-04): every people inherits the
 * mammal kind's `xy`, so every people offers male, female and intersex at
 * character creation. Ten peoples said `dioecious` — a plant word — and so
 * offered only two; six said `xy`. Read off the SHIPPED rows, through their
 * kinds, for every species `char-gen.yaml` offers.
 */
import '../../../../../../test-bootstrap';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import { validSexSet } from '../EmbodyController';
import { effectiveRow, inheritanceIndex } from '../../../../../../../scripts/pack-roots';

const CONFIG = new URL('../../../../../config/char-gen.yaml', import.meta.url);

describe('every people offers male, female and intersex', () => {
  const peoples = (parse(readFileSync(CONFIG, 'utf8')) as { species: { path: string }[] }).species;
  const idx = inheritanceIndex();

  it('char-gen offers peoples', () => {
    expect(peoples.length).toBeGreaterThanOrEqual(10);
  });

  for (const { path } of peoples) {
    it(path.split('/').pop()!, () => {
      const system = (effectiveRow(path, idx.rows, idx.rules).data as { sexDeterminationSystem?: string })
        .sexDeterminationSystem;
      expect(system).toBe('xy');
      expect(validSexSet(system ?? '')).toEqual(['male', 'female', 'intersex']);
    });
  }
});
