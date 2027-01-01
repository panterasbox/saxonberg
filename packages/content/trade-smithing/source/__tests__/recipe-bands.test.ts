/**
 * ⚠ Every recipe slot's `minGrade` is a real band word.
 *
 * `Grade.of` throws on anything else, and it throws at the reverse-match
 * every `quench` runs over the WHOLE catalogue — so one recipe reading
 * `minGrade: good` (there is no such band: poor · fair · fine ·
 * exceptional · masterful) broke the smithing finish for every recipe in
 * the game, logged and silent (controller-liquidity W9).
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { shippedDocuments } from '@saxonberg/server/pack-roots';
import { GRADE_BANDS } from '@saxonberg/server/mud/lib/craft/Grade';

describe('recipe grade floors', () => {
  it('⭐ every minGrade names one of the five bands', () => {
    const bad: string[] = [];
    const shipped = shippedDocuments('recipe').filter((d) => d.pack === 'trade-smithing');
    expect(shipped).not.toHaveLength(0);
    for (const { file } of shipped) {
      const doc = YAML.parse(readFileSync(file, 'utf8')) as {
        inputSlots?: { slot: string; minGrade?: string }[];
      };
      for (const s of doc.inputSlots ?? []) {
        if (s.minGrade !== undefined && !(GRADE_BANDS as readonly string[]).includes(s.minGrade)) {
          bad.push(`${file} ${s.slot}: ${s.minGrade}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
