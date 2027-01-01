/**
 * ⭐ The shipped species rows say which kinds have a mind (mind D2; species
 * W1): a mind is the `Mind` capability, composed by the animal classes —
 * every animal's mind is fed by the seven (the `Animal` class's own), a
 * person adds filth (its kind row, content review 8) — and by the shade and
 * the tutor-bot, minds with no body to feed them (the `Mind` default). A
 * plant, a fungus, an insect composes none. Every feed word is in the
 * vocabulary.
 */
import { describe, expect, it } from 'vitest';
import { effectiveRow, inheritanceIndex, isAbstractRow } from '../../../../../scripts/pack-roots';
import { MIND_FEEDS } from '../MindFeed';

const C = '/platform/idea/species/';
const SPECIES = new Set(['Insect', 'Animal', 'Domesticate', 'AquaticAnimal', 'Person', 'ConstructedPerson', 'Spirit', 'Plant', 'Fungus'].map((c) => C + c));
/** The classes whose default feeds are the animal seven. */
const ANIMAL_CLASSES = new Set(['Animal', 'Domesticate', 'AquaticAnimal', 'Person'].map((c) => C + c));
/** The classes with a mind and no body feeds by default. */
const NO_BODY_CLASSES = new Set(['ConstructedPerson', 'Spirit'].map((c) => C + c));
const HOMINID = '/nature/idea/species/kind/hominid';
const ANIMAL_FEEDS = ['hunger', 'thirst', 'tiredness', 'pain', 'cold', 'heat', 'relief'];
const NO_BODY = new Set([
  '/nature/idea/species/shade',
  '/nature/idea/species/constructa/constructa/sapiens',
]);

interface Row { path: string; cls: string; data: Record<string, unknown>; chain: string[] }

function speciesRows(): Row[] {
  const idx = inheritanceIndex();
  const out: Row[] = [];
  for (const [path, row] of idx.rows) {
    const eff = effectiveRow(path, idx.rows, idx.rules);
    if (eff.error || !eff.class || !SPECIES.has(eff.class)) continue;
    if (isAbstractRow(path, idx.rows)) continue;
    const chain: string[] = [];
    let p = row.raw.extends;
    while (typeof p === 'string') { chain.push(p); p = idx.rows.get(p)?.raw.extends; }
    out.push({ path, cls: eff.class, data: eff.data as Record<string, unknown>, chain });
  }
  return out;
}

/** The feeds a row's species reads: its own line, else its class's default; `null` = no mind. */
function feedsOf(r: Row): unknown {
  if (r.data.mind !== undefined) return r.data.mind;
  if (ANIMAL_CLASSES.has(r.cls)) return ANIMAL_FEEDS;
  if (NO_BODY_CLASSES.has(r.cls)) return [];
  return null;
}

describe('species rows — a mind (mind D2)', () => {
  const rows = speciesRows();

  it('there are rows to check', () => {
    expect(rows.length).toBeGreaterThan(20);
  });

  it('⭐ every animal row reads the animal feeds; every person adds filth', () => {
    const animals = rows.filter((r) => ANIMAL_CLASSES.has(r.cls));
    expect(animals.length).toBeGreaterThan(20);
    for (const r of animals) {
      const expected = r.chain.includes(HOMINID) ? [...ANIMAL_FEEDS, 'filth'] : ANIMAL_FEEDS;
      expect(feedsOf(r), r.path).toEqual(expected);
    }
  });

  it('the shade and the tutor-bot are minds with nothing to feed them', () => {
    for (const p of NO_BODY) {
      const r = rows.find((x) => x.path === p)!;
      expect(NO_BODY_CLASSES.has(r.cls), p).toBe(true);
      expect(feedsOf(r), p).toEqual([]);
    }
  });

  it('a row of a class with no mind states none', () => {
    for (const r of rows.filter((x) => !ANIMAL_CLASSES.has(x.cls) && !NO_BODY_CLASSES.has(x.cls))) {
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
