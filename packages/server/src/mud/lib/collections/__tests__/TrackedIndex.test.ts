/**
 * TrackedIndex — members under keys, with the reverse map (sweep-2 N1).
 * Storage only: the invariants are that a member sits under exactly the keys
 * it was last given, that a bucket and the reverse map agree, and that a
 * rebuild swaps in whole.
 */
import { describe, it, expect } from 'vitest';
import { TrackedIndex } from '../TrackedIndex';

describe('TrackedIndex', () => {
  it('puts a member under its keys and finds its keys back', () => {
    const ix = new TrackedIndex<string>();
    expect(ix.set('a', ['', 'room:1'])).toBe(true);
    expect([...ix.members('')]).toEqual(['a']);
    expect(ix.has('room:1', 'a')).toBe(true);
    expect(ix.keysOf('a')).toEqual(['', 'room:1']);
    expect(ix.countOf('room:1')).toBe(1);
    expect(ix.size).toBe(1);
  });

  it('moving a member leaves its old keys and empties their buckets', () => {
    const ix = new TrackedIndex<string>();
    ix.set('a', ['room:1']);
    ix.set('b', ['room:1']);
    ix.set('a', ['room:2']);
    expect([...ix.members('room:1')]).toEqual(['b']);
    expect([...ix.members('room:2')]).toEqual(['a']);
    ix.set('b', ['room:2']);
    expect(ix.countOf('room:1')).toBe(0);
    expect(ix.members('room:1').size).toBe(0);
  });

  it('answers false when the keys did not change', () => {
    const ix = new TrackedIndex<string>();
    ix.set('a', ['x', 'y']);
    expect(ix.set('a', ['y', 'x'])).toBe(false);
    expect(ix.set('a', ['y'])).toBe(true);
  });

  it('an empty key list drops the member', () => {
    const ix = new TrackedIndex<string>();
    ix.set('a', ['x']);
    expect(ix.set('a', [])).toBe(true);
    expect(ix.holds('a')).toBe(false);
    expect(ix.countOf('x')).toBe(0);
    expect(ix.set('a', [])).toBe(false);
  });

  it('drop takes a member out of every key', () => {
    const ix = new TrackedIndex<object>();
    const m = {};
    ix.set(m, ['p', 'q']);
    ix.drop(m);
    expect(ix.countOf('p') + ix.countOf('q')).toBe(0);
    expect(ix.keysOf(m)).toEqual([]);
    ix.drop(m); // idempotent
  });

  it('collapses duplicate keys', () => {
    const ix = new TrackedIndex<string>();
    ix.set('a', ['x', 'x']);
    expect(ix.keysOf('a')).toEqual(['x']);
    expect(ix.countOf('x')).toBe(1);
  });

  it('replaceWith swaps in a whole new index; a view taken before still reads the old', () => {
    const ix = new TrackedIndex<string>();
    ix.set('a', ['x']);
    const before = ix.members('x');
    ix.replaceWith([
      ['b', ['x']],
      ['c', ['y']],
    ]);
    expect([...ix.members('x')]).toEqual(['b']);
    expect(ix.holds('a')).toBe(false);
    expect([...before]).toEqual(['a']);
    ix.clear();
    expect(ix.size).toBe(0);
  });
});
