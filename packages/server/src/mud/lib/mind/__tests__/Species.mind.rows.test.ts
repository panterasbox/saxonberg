/**
 * ⭐ The shipped species rows say which kinds have a mind (mind D2): every
 * row under the animal kind inherits its six feeds, and a person adds filth
 * (content review 8); the shade and the
 * tutor-bot are minds with no body to feed them; anything else — a plant,
 * a fungus, a colony — states nothing and has none. Every feed word is in
 * the vocabulary.
 */
import { describe, expect, it } from 'vitest';
import { effectiveRow, inheritanceIndex, isAbstractRow } from '../../../../../scripts/pack-roots';
import { MIND_FEEDS } from '../MindFeed';

const SPECIES = '/platform/idea/species/Species';
const ANIMAL = '/stuff/idea/species/kind/animal';
const HOMINID = '/stuff/idea/species/kind/hominid';
const ANIMAL_FEEDS = ['hunger', 'thirst', 'tiredness', 'pain', 'cold', 'heat'];
const NO_BODY = new Set([
  '/stuff/idea/species/shade',
  '/stuff/idea/species/constructa/metallica/tutor-bot/mk-iv',
]);

interface Row { path: string; data: Record<string, unknown>; chain: string[] }

function speciesRows(): Row[] {
  const idx = inheritanceIndex();
  const out: Row[] = [];
  for (const [path, row] of idx.rows) {
    const eff = effectiveRow(path, idx.rows, idx.rules);
    if (eff.error || eff.class !== SPECIES) continue;
    if (isAbstractRow(path, idx.rows)) continue;
    const chain: string[] = [];
    let p = row.raw.extends;
    while (typeof p === 'string') { chain.push(p); p = idx.rows.get(p)?.raw.extends; }
    out.push({ path, data: eff.data as Record<string, unknown>, chain });
  }
  return out;
}

describe('species rows — a mind (mind D2)', () => {
  const rows = speciesRows();

  it('there are rows to check', () => {
    expect(rows.length).toBeGreaterThan(20);
  });

  it('⭐ every animal row inherits the animal feeds; every person adds filth', () => {
    const animals = rows.filter((r) => r.chain.includes(ANIMAL) && !NO_BODY.has(r.path));
    expect(animals.length).toBeGreaterThan(20);
    for (const r of animals) {
      if (r.data.mind === 'none') continue;
      const expected = r.chain.includes(HOMINID) ? [...ANIMAL_FEEDS, 'filth'] : ANIMAL_FEEDS;
      expect(r.data.mind, r.path).toEqual(expected);
    }
  });

  it('the shade and the tutor-bot are minds with nothing to feed them', () => {
    for (const p of NO_BODY) expect(rows.find((r) => r.path === p)?.data.mind, p).toEqual([]);
  });

  it('a row outside the animal kind states no mind unless it is one of those', () => {
    for (const r of rows.filter((x) => !x.chain.includes(ANIMAL) && !NO_BODY.has(x.path))) {
      expect(r.data.mind ?? null, r.path).toBeNull();
    }
  });

  it('every feed written anywhere is a word the vocabulary knows', () => {
    for (const r of rows) {
      const m = r.data.mind;
      if (!Array.isArray(m)) continue;
      for (const w of m) expect(MIND_FEEDS as readonly string[], r.path).toContain(w);
    }
  });
});
