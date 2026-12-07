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
import { SexDetermination } from '../../../../../lib/species/SexDetermination';
import { effectiveRow, effectiveRows, inheritanceIndex } from '../../../../../../../scripts/pack-roots';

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
      expect(SexDetermination.sexesOf(system ?? '')).toEqual(['male', 'female', 'intersex']);
    });
  }
});

/**
 * ⭐ row-folders (2026-12-06): enrollment and the body read ONE table, so
 * every system a shipped species names must be in it — a system missing
 * from the table would offer no sex at enrollment and accept none in the
 * body, silently.
 */
describe('every shipped species names a system the one sex table knows', () => {
  const systems = new Set<string>();
  for (const row of effectiveRows()) {
    const sys = (row.data as { sexDeterminationSystem?: unknown } | undefined)?.sexDeterminationSystem;
    if (typeof sys === 'string') systems.add(sys);
  }

  it('finds the systems', () => {
    expect(systems.size).toBeGreaterThan(1);
  });

  for (const sys of systems) {
    it(sys, () => {
      expect(Object.keys(SexDetermination.SEXES_BY_SYSTEM)).toContain(sys);
    });
  }
});
