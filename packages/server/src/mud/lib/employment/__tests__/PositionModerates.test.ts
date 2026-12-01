/**
 * `Position.moderates` and `Position.exOfficio` (moderation-go-live N3) —
 * what a seat grants under moderation is data on the seat, and an unknown
 * act or level is a content typo that THROWS rather than a seat that
 * quietly grants nothing.
 */
import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { Position } from '../Position';

const base = { key: 'constable', label: 'keeping the peace', wageRate: 0 };

describe('Position.moderates', () => {
  it('round-trips, and absent stays absent', () => {
    const p = Position.fromData({
      ...base,
      exOfficio: true,
      moderates: { acts: ['mute', 'ban'], levels: ['character'] },
    });
    expect(p.moderates).toEqual({ acts: ['mute', 'ban'], levels: ['character'] });
    expect(p.exOfficio).toBe(true);
    expect(Position.fromData(p.serialize()).serialize()).toEqual(p.serialize());
    const plain = Position.fromData(base);
    expect(plain.moderates).toBeUndefined();
    expect(plain.exOfficio).toBe(false);
    expect('moderates' in plain.serialize()).toBe(false);
    expect('exOfficio' in plain.serialize()).toBe(false);
  });

  it('⛔ an unknown act or level throws', () => {
    expect(() => Position.fromData({ ...base, moderates: { acts: ['jail'], levels: [] } as never })).toThrow(/not a moderation act/);
    expect(() => Position.fromData({ ...base, moderates: { acts: ['ban'], levels: ['planet'] } as never })).toThrow(/not a ban level/);
    expect(() => Position.fromData({ ...base, moderates: { acts: [], levels: [] } as never })).toThrow(/names no act/);
    expect(() => Position.fromData({ ...base, moderates: true as never })).toThrow();
  });
});
