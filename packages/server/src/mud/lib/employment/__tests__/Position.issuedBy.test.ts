/**
 * A seat's `issuedBy` (alpha-places W11): the issuers it asks to hand its
 * holder something on hiring — coerced at the factory, refused when
 * malformed, round-tripped by serialize.
 */

import { describe, it, expect } from 'vitest';
import { Position } from '../Position';

const AUTHORITY = '/system/tpa/idea/teleport-authority';

describe('Position.issuedBy', () => {
  it('is empty when absent and not serialized', () => {
    const p = Position.of({ key: 'member', label: 'member', wageRate: 0 });
    expect(p.issuedBy).toEqual([]);
    expect('issuedBy' in p.serialize()).toBe(false);
  });

  it('keeps a list of issuer paths and round-trips', () => {
    const p = Position.fromData({ key: 'member', label: 'member', wageRate: 0, issuedBy: [AUTHORITY] });
    expect(p.issuedBy).toEqual([AUTHORITY]);
    const back = Position.fromData(p.serialize());
    expect(back.issuedBy).toEqual([AUTHORITY]);
    expect(back.serialize()).toEqual(p.serialize());
  });

  it('throws on a value that is not a list', () => {
    expect(() =>
      Position.of({ key: 'member', label: 'member', wageRate: 0, issuedBy: AUTHORITY as unknown as string[] }),
    ).toThrow(/Position\.issuedBy: expected a list/);
  });

  it('throws on an entry that is not a path', () => {
    for (const bad of [42, '', 'system/tpa', ' /padded', null]) {
      expect(() =>
        Position.fromData({ key: 'member', label: 'member', wageRate: 0, issuedBy: [bad as unknown as string] }),
      ).toThrow(/Position\.issuedBy\[0\]/);
    }
  });
});
