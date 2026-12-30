/**
 * NameIndex answers exactly what the one rule answers over the whole
 * collection — for every phrase the rule treats specially — while handing it
 * one letter's bucket.
 */

import { describe, expect, it, vi } from 'vitest';
import { GrammarApi, type NameEntry } from '../../../api/grammar';
import { NameIndex } from '../NameIndex';

const entry = (id: string, ...keywords: string[]): NameEntry<string> => ({ value: id, keywords, title: id });
const ENTRIES = [
  entry('b-east', 'east quay', 'landing'),
  entry('c-west', 'west quay'),
  entry('a-dock', 'dry dock', 'basin'),
  entry('d-loaf', 'loaf', 'lean loaf'),
  entry('e-knife', 'knife'),
  entry('f-berry', 'berry'),
  entry('g-red', 'long red rod'),
  entry('h-long', 'long rod'),
];
const PHRASES = [
  'quay', 'quays', 'the east quay', 'East', 'dr', 'dry dock', '"dry dock"', '"dry"', "'dry dock'", 'dock', 'second quay',
  '1st quay', 'last quay', 'third quay', 'loaves', 'loaf', 'knives', 'berries', 'long rod', 'long red', 'long red pole',
  'the', 'second', '', '   ', 'harbor', 'quay east', '"dry', 'the long red rods',
];
const order = (a: string, b: string) => a.localeCompare(b);
const sorted = [...ENTRIES].sort((a, b) => order(a.value, b.value));

describe('NameIndex', () => {
  it.each(PHRASES)('answers %j as the rule does over them all', (said) => {
    const index = new NameIndex<string>(order);
    index.replaceWith(ENTRIES);
    expect(index.named(said)).toEqual(GrammarApi.nameAmong(said, sorted));
    // and the same when they came one at a time, in any order
    const grown = new NameIndex<string>(order);
    for (const e of [...ENTRIES].reverse()) grown.set(e);
    expect(grown.named(said)).toEqual(GrammarApi.nameAmong(said, sorted));
  });

  it('hands the rule one letter of the collection', () => {
    const index = new NameIndex<string>(order);
    index.replaceWith(ENTRIES);
    const rule = vi.spyOn(GrammarApi, 'nameAmong');
    index.named('knife');
    expect(rule.mock.calls[0]![1]).toHaveLength(1);
    rule.mockRestore();
  });

  it('a member renamed or dropped answers to nothing it did', () => {
    const index = new NameIndex<string>(order);
    index.replaceWith(ENTRIES);
    index.set(entry('e-knife', 'blade'));
    expect(index.named('knife').kind).toBe('none');
    expect(index.named('blade')).toEqual({ kind: 'one', one: 'e-knife' });
    index.drop('e-knife');
    expect(index.named('blade')).toEqual({
      kind: 'none',
      offered: sorted.map((e) => e.title).filter((t) => t !== 'e-knife'),
    });
    index.drop('never held');
  });

  it('a member whose order changed under it is dropped all the same', () => {
    const rank = new Map([['a', 1], ['b', 2]]);
    const index = new NameIndex<string>((x, y) => rank.get(x)! - rank.get(y)!);
    index.set(entry('a', 'ash'));
    index.set(entry('b', 'birch'));
    rank.set('b', 0);
    index.drop('b');
    expect(index.named('birch').kind).toBe('none');
    expect(index.named('ash')).toEqual({ kind: 'one', one: 'a' });
  });

  it('among narrows who may be named', () => {
    const index = new NameIndex<string>(order);
    index.replaceWith(ENTRIES);
    expect(index.named('quay', (m) => m === 'c-west')).toEqual({ kind: 'one', one: 'c-west' });
    expect(index.named('quay', () => false)).toEqual({ kind: 'none', offered: [] });
  });
});
