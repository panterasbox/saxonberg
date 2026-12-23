/**
 * lint:cultures on throwaway content trees — each arm fails a planted row,
 * naming the entry, and the shipped tree passes.
 */
import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { checkCultures, vocabulary, type Vocabulary } from '../check-cultures';

const KINDS = {
  'kinds/people/culture.yaml': { title: 'Culture', traits: { shipped: { dir: 'cultures' }, titled: { field: 'name' } } },
  'kinds/people/language.yaml': {
    title: 'Language',
    traits: { shipped: { dir: 'languages' }, keyworded: { keywords: 'handle', unique: true }, titled: { field: 'name' } },
  },
  'kinds/people/script.yaml': { title: 'Script', traits: { shipped: { dir: 'scripts' }, titled: { field: 'name' } } },
};

const SOUNDS = {
  consonants: ['k', 'g', 't', 'd', 'r', 'n', 'm', 'l', 'b', 'th'],
  initialOnly: ['h'],
  vowels: ['a', 'o', 'u', 'i'],
  syllables: ['V', 'VC', 'CV', 'CVC', 'CVCC'],
  openings: ['br', 'dr', 'gr', 'kr', 'tr', 'thr'],
};

const CULTURE = '/culture/hold/cultures/hold';
const culture = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  name: 'Ninefold Hold',
  conditions: { biome: 'underground', scarce: ['light', 'wood'], abundant: ['stone'], above: { biome: 'alpine', anthrome: 'rangeland' } },
  ethos: [{ pole: 'traditional', fiercely: true }, { pole: 'proprietary' }],
  seed: [{ disposition: 'candor', valence: 30, expresses: 'ethos.proprietary' }],
  language: '/culture/hold/languages/hold-tongue',
  holidays: [{ name: 'First Cut', month: 'Ingot', day: 1, expresses: 'ethos.traditional' }],
  ...over,
});
const language = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  name: 'the hold tongue',
  handle: 'hold',
  culture: CULTURE,
  sounds: SOUNDS,
  words: [{ word: 'gromm', gloss: 'stone', expresses: 'conditions.abundant.stone' }],
  phrases: [{ text: 'Gromm tarn.', gloss: 'stone keeps', expresses: 'conditions.abundant.stone' }],
  ...over,
});

const VOCAB: Vocabulary = {
  needs: new Set(['light', 'fuel', 'food-raw', 'housing']),
  materials: new Set(['stone', 'wood', 'ore', 'metal']),
  biomes: new Set(['underground', 'alpine', 'meadow']),
  anthromes: new Set(['rangeland', 'village']),
};

/** `<tmp>/{platform,cultures}/…` — the platform declares the kinds, the cultures pack ships one folder per culture. */
function tree(files: Record<string, unknown>): string {
  const content = mkdtempSync(join(tmpdir(), 'cultures-'));
  const packs: Record<string, { root: string; files: Record<string, unknown> }> = {
    platform: { root: '/platform', files: { ...KINDS, 'languages/trade.yaml': { name: 'the trade tongue', handle: 'trade', common: true } } },
    cultures: { root: '/culture', files },
  };
  for (const [id, p] of Object.entries(packs)) {
    const dir = join(content, id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'pack.yaml'), YAML.stringify({ id, root: p.root }));
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: `@saxonberg/content-${id}`, dependencies: {} }));
    for (const [rel, body] of Object.entries(p.files)) {
      const file = join(dir, 'content', rel);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, YAML.stringify(body));
    }
  }
  return content;
}

const hold = (c: Record<string, unknown> = {}, l: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): string[] =>
  checkCultures(
    tree({ 'hold/cultures/hold.yaml': culture(c), 'hold/languages/hold-tongue.yaml': language(l), ...extra }),
    VOCAB,
  );

describe('lint:cultures', () => {
  it('a sound culture, its language and the trade tongue pass', () => {
    expect(hold()).toEqual([]);
  });

  it('⭐ a condition outside the vocabulary fails, naming the entry (scarce: [quiet])', () => {
    expect(hold({ conditions: { scarce: ['quiet'] } }).join('\n')).toMatch(/conditions\.scarce 'quiet' is not a need, a material, a biome or an anthrome/);
    expect(hold({ conditions: { biome: 'lava' } }).join('\n')).toMatch(/conditions\.biome 'lava' is not a biome/);
    expect(hold({ conditions: { above: { anthrome: 'meadow' } } }).join('\n')).toMatch(/above\.anthrome 'meadow' is not an anthrome/);
  });

  it('⭐ a hold word with an e fails; the same word marked loan passes', () => {
    const bad = hold({}, { words: [{ word: 'bek', gloss: 'x', expresses: 'conditions.abundant.stone' }] });
    expect(bad.join('\n')).toMatch(/'bek' breaks the sounds of the hold tongue/);
    expect(hold({}, { words: [{ word: 'bek', gloss: 'x', loan: 'a city word', expresses: 'conditions.abundant.stone' }] })).toEqual([]);
  });

  it('a set phrase is held to the sounds too', () => {
    expect(hold({}, { phrases: [{ text: 'Gromm best.', gloss: 'x', expresses: 'conditions.abundant.stone' }] }).join('\n')).toMatch(/'best \(in "Gromm best\."\)' breaks/);
  });

  it('⭐ an ethos with two poles on one axis fails; so does one over three points; an empty one passes', () => {
    expect(hold({ ethos: [{ pole: 'traditional' }, { pole: 'innovative' }] }).join('\n')).toMatch(/both 'traditional' and 'innovative' on the change axis/);
    expect(hold({ ethos: [{ pole: 'traditional', fiercely: true }, { pole: 'open', fiercely: true }] }).join('\n')).toMatch(/spends 4 points/);
    expect(hold({ ethos: [{ pole: 'grumpy' }] }).join('\n')).toMatch(/ethos pole 'grumpy' is not a pole/);
    expect(hold({ ethos: [], seed: [], holidays: [] })).toEqual([]);
  });

  it('a citation of a claim the culture does not make fails, naming it', () => {
    expect(hold({}, { words: [{ word: 'gromm', gloss: 'stone', expresses: 'conditions.abundant.gold' }] }).join('\n')).toMatch(
      /word 'gromm' cites 'conditions\.abundant\.gold', a claim Ninefold Hold does not make/,
    );
    expect(hold({ seed: [{ disposition: 'candor', valence: 30, expresses: 'ethos.open' }] }).join('\n')).toMatch(/seed 'candor' cites 'ethos\.open'/);
    expect(hold({ holidays: [{ name: 'First Cut', month: 'Ingot', day: 1, expresses: 'seed.warmth' }] }).join('\n')).toMatch(/holiday 'First Cut' cites 'seed\.warmth'/);
  });

  it("a culture's word with no citation fails; a seed with none fails its parse", () => {
    expect(hold({}, { words: [{ word: 'gromm', gloss: 'stone' }] }).join('\n')).toMatch(/word 'gromm' cites no claim/);
    expect(hold({ seed: [{ disposition: 'candor', valence: 30 }] }).join('\n')).toMatch(/cites no claim/);
  });

  it('a script citing a claim its culture lacks fails', () => {
    const out = hold({}, {}, { 'hold/scripts/tally.yaml': { name: 'tally script', culture: CULTURE, expresses: 'conditions.scarce.time' } });
    expect(out.join('\n')).toMatch(/script 'tally script' cites 'conditions\.scarce\.time'/);
  });

  it('two languages with one handle fail; a reference to an unshipped row fails', () => {
    const twice = hold({}, {}, { 'other/languages/hold.yaml': { name: 'another', handle: 'hold' } });
    expect(twice.join('\n')).toMatch(/handle 'hold' is already/);
    expect(hold({ script: '/culture/hold/scripts/nothing' }).join('\n')).toMatch(/script '\/culture\/hold\/scripts\/nothing' names no shipped script/);
  });

  it('the shipped tree passes, and its vocabulary holds the words Ninefold names', () => {
    const v = vocabulary();
    for (const w of ['stone', 'ore', 'metal', 'wood']) expect(v.materials.has(w), w).toBe(true);
    for (const w of ['underground', 'alpine', 'meadow']) expect(v.biomes.has(w), w).toBe(true);
    expect(checkCultures(undefined, v)).toEqual([]);
  });
});
