/**
 * NameBank — a culture's tiered pool and the suggester on it (culture-language
 * D2): the shape its parse refuses, the tier drawn by weight, the empty tier
 * falling to the next, the real-name riff, and the frequencies over 10 000
 * seeded draws.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { NameBank, NAME_TIERS, type NameDraw, type NameTier } from '../NameBank';
import { Seeded } from '../../Seeded';

const PATH = '/test/name-banks/city';
const CULTURE = '/test/cultures/city';

const bank = (over: Record<string, unknown> = {}): NameBank =>
  new NameBank(
    {
      culture: CULTURE,
      weights: { common: 80, uncommon: 17, rare: 3 },
      given: { common: ['Alden', 'Bram', 'Cora'], uncommon: ['Dagna', 'Brunna'], rare: ['Azaril', { name: 'Tolla', loan: 'a hold name' }] },
      surname: { common: ['Ashby', 'Reed'], uncommon: ['Tealeaf'], rare: ['Myastan'] },
      ...over,
    },
    PATH,
  );

/** A seeded draw sequence: the same seed gives the same names, on any machine. */
function seeded(seed: number): NameDraw {
  let i = 0;
  return () => Seeded.unit(seed, i++);
}

describe('NameBank — the shape', () => {
  it('reads tiers, weights, its culture and the marks', () => {
    const b = bank();
    expect(b.culture).toBe(CULTURE);
    expect(b.weights).toEqual({ common: 80, uncommon: 17, rare: 3 });
    expect(b.tier('given', 'rare')).toEqual([
      { name: 'Azaril', homage: null, loan: null },
      { name: 'Tolla', homage: null, loan: 'a hold name' },
    ]);
    expect(b.entries()).toHaveLength(11);
  });

  it('⭐ refuses a bank with no culture', () => {
    expect(() => new NameBank({ given: { common: ['A'] } }, PATH)).toThrow(/'culture' is required/);
  });

  it('refuses a mark below the rare tier, a mark with no reason, and a tier that is not one', () => {
    expect(() => bank({ given: { common: [{ name: 'Tolla', loan: 'x' }] } })).toThrow(/belongs in the rare tier/);
    expect(() => bank({ given: { rare: [{ name: 'Tolla' }] } })).toThrow(/says why/);
    expect(() => bank({ given: { rare: [{ name: 'Tolla', loan: 'x', homage: 'y' }] } })).toThrow(/one mark/);
    expect(() => bank({ given: { legendary: ['Tolla'] } })).toThrow(/'given\.legendary' is not a tier/);
    expect(() => bank({ given: ['Tolla'] })).toThrow(/must be tiers/);
    expect(() => bank({ weights: { common: -1 } })).toThrow(/weights\.common/);
  });
});

describe('NameBank — the draw', () => {
  it('⭐ the tier frequencies follow the weights over 10 000 seeded draws', () => {
    const b = bank();
    const draw = seeded(20261223);
    const counts: Record<NameTier, number> = { common: 0, uncommon: 0, rare: 0 };
    for (let i = 0; i < 10_000; i++) counts[b.tierFor(draw)]++;
    // 80 / 17 / 3, within a tolerance well past the sampling error (σ ≈ 0.4 %).
    expect(counts.common / 10_000).toBeCloseTo(0.8, 1);
    expect(Math.abs(counts.uncommon / 10_000 - 0.17)).toBeLessThan(0.015);
    expect(Math.abs(counts.rare / 10_000 - 0.03)).toBeLessThan(0.008);
    // And the names drawn land in their tier's share.
    const tierOf = new Map(b.entries().filter((e) => e.part === 'given').map((e) => [e.entry.name, e.tier]));
    const drawn: Record<NameTier, number> = { common: 0, uncommon: 0, rare: 0 };
    const names = seeded(7);
    for (let i = 0; i < 10_000; i++) drawn[tierOf.get(b.reroll(names).name)!]++;
    expect(Math.abs(drawn.rare / 10_000 - 0.03)).toBeLessThan(0.008);
  });

  it('the same seed gives the same suggestion', () => {
    expect(bank().reroll(seeded(42))).toEqual(bank().reroll(seeded(42)));
  });

  it("suggest prefers a given name sharing the real name's first letter (within the drawn tier)", () => {
    const b = bank({ given: { common: ['Alden', 'Bram', 'Cora'], uncommon: ['Brunna', 'Dagna'], rare: ['Balasar', 'Azaril'] } });
    const draw = seeded(3);
    for (let i = 0; i < 50; i++) {
      const s = b.suggest('Bobby Schaetzle', draw);
      expect(s.name[0]).toBe('B');
      expect(b.entries().map((e) => e.entry.name)).toContain(s.surname);
    }
  });

  it('an empty tier falls to the next; a bank with no given names answers the real name, else Newcomer', () => {
    const onlyRare = bank({ given: { rare: ['Azaril'] }, surname: {} });
    for (let i = 0; i < 20; i++) expect(onlyRare.reroll()).toEqual({ name: 'Azaril' });
    const empty = bank({ given: {}, surname: {} });
    expect(empty.suggest('Zelda')).toEqual({ name: 'Zelda' });
    expect(empty.reroll()).toEqual({ name: 'Newcomer' });
  });

  it("pickFrom reads one named tier (the guest's common surname)", () => {
    const b = bank();
    for (let i = 0; i < 20; i++) expect(['Ashby', 'Reed']).toContain(b.pickFrom('surname', 'common'));
    expect(bank({ surname: {} }).pickFrom('surname', 'common')).toBeUndefined();
  });
});

describe("the shipped banks", () => {
  const CONTENT = fileURLToPath(new URL('../../../../../../content/cultures/content/', import.meta.url));
  const read = (rel: string): Record<string, unknown> => YAML.parse(readFileSync(CONTENT + rel, 'utf8')) as Record<string, unknown>;

  it("Terminus's bank is tiered 80 / 17 / 3 with hold names only at the rare tier, marked loan", () => {
    const b = new NameBank(read('terminus/name-banks/terminus.yaml'), '/culture/terminus/name-banks/terminus');
    expect(b.culture).toBe('/culture/terminus/cultures/terminus');
    expect(b.weights).toEqual({ common: 80, uncommon: 17, rare: 3 });
    const tolla = b.entries().find((e) => e.entry.name === 'Tolla')!;
    expect(tolla.tier).toBe('rare');
    expect(tolla.entry.loan).toBeTruthy();
    for (const t of NAME_TIERS) expect(b.tier('given', t).length).toBeGreaterThan(0);
  });

  it("Ninefold Hold's surnames are its nine halls", () => {
    const b = new NameBank(read('ninefold-hold/name-banks/ninefold-hold.yaml'), '/culture/ninefold-hold/name-banks/ninefold-hold');
    expect(b.tier('surname', 'common').map((e) => e.name)).toContain('Ninthall');
    expect(b.entries().filter((e) => e.part === 'surname')).toHaveLength(9);
  });
});
