/**
 * lint:one-substance: two material rows with one name are two of one substance,
 * unless the list says they are two things, and the list cannot go stale.
 */
import { describe, it, expect } from 'vitest';
import { checkOneSubstance } from '../check-one-substance';
import type { TemplateRow } from '../pack-roots';

function rows(...all: Array<[string, Record<string, unknown>]>): Map<string, TemplateRow> {
  return new Map(all.map(([path, raw]) => [path, { path, file: `/content/x/content${path}.yaml`, pack: path.split('/')[2]!, raw }]));
}
const stuff = (name: string, more: Record<string, unknown> = {}) => ({ class: '/platform/idea/material/LiquidFood', data: { name }, ...more });

const PRESSED = '/trade/hospitality/idea/material/orange-juice';
const CARTON = '/trade/bottling/idea/material/orange-juice';

describe('lint:one-substance', () => {
  it('fires on one substance in two packs, whichever way the word is written', () => {
    expect(checkOneSubstance(rows([PRESSED, stuff('orange juice')], [CARTON, stuff('Orange-Juice')]), {})).toEqual([
      `'orange juice' is 2 rows: ${CARTON}, ${PRESSED}`,
    ]);
  });

  it('fires on a child that only inherits its parent’s name', () => {
    const child = '/trade/bottling/idea/material/carton-juice';
    expect(checkOneSubstance(rows([PRESSED, stuff('orange juice')], [child, { extends: PRESSED, data: { density: 1040 } }]), {})).toHaveLength(1);
  });

  it('quiet on a kind, on a good made of it, and on another name', () => {
    expect(
      checkOneSubstance(
        rows(
          [PRESSED, stuff('orange juice')],
          ['/trade/hospitality/idea/material/kind/orange-juice', stuff('orange juice', { abstract: true })],
          ['/goods/cuisine/thing/drink/orange-juice', stuff('orange juice')],
          ['/trade/hospitality/idea/material/lime-juice', stuff('lime juice')],
        ),
        {},
      ),
    ).toEqual([]);
  });

  it('a listed pair passes; a third row, or a pair that is gone, does not', () => {
    const allowed = { ash: { rows: ['/a/idea/material/mineral/ash', '/a/idea/material/wood/ash'], why: 'two things' } };
    const pair: Array<[string, Record<string, unknown>]> = [
      ['/a/idea/material/wood/ash', stuff('ash')],
      ['/a/idea/material/mineral/ash', stuff('ash')],
    ];
    expect(checkOneSubstance(rows(...pair), allowed)).toEqual([]);
    expect(checkOneSubstance(rows(...pair, ['/b/idea/material/ash', stuff('ash')]), allowed)[0]).toMatch(/3 rows/);
    expect(checkOneSubstance(rows(pair[0]!), allowed)[0]).toMatch(/drop the listing/);
  });
});
