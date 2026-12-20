/**
 * Program — whose show it is (front-page-sources D11): the player whose
 * home owns it, else the one in the chair, else nobody.
 */

import { describe, it, expect } from 'vitest';
import { Program, type ProgramData } from '../Program';

const base: ProgramData = {
  title: 'The Cafe Hour',
  owner: '/home/p-ada',
  ownerName: 'Ada',
  calendar: [],
  feeds: {},
  runner: null,
};

describe('Program.hostPlayerId', () => {
  it('a home-owned program is its owner\'s, whoever runs it', () => {
    expect(new Program('cafe-hour', base).hostPlayerId()).toBe('p-ada');
    expect(new Program('cafe-hour', { ...base, runner: 'p-bo' }).hostPlayerId()).toBe('p-ada');
  });

  it('an institution\'s program is its runner\'s, else nobody\'s', () => {
    const owned = { ...base, owner: '/compact/executive/organization/prime-minister', ownerName: 'executive' };
    expect(new Program('pm-hour', { ...owned, runner: 'p-bo' }).hostPlayerId()).toBe('p-bo');
    expect(new Program('pm-hour', owned).hostPlayerId()).toBeNull();
  });

  it('a path below a home is not a home', () => {
    expect(new Program('x1', { ...base, owner: '/home/p-ada/club' }).hostPlayerId()).toBeNull();
  });
});

describe('Program — when it airs is its calendar (W8 C1)', () => {
  const weekly = {
    id: 'show0001',
    label: 'The Cafe Hour',
    source: 'calendar',
    addedAtS: 0,
    clock: 'wall' as const,
    on: '2027-01-02',
    at: '10:00',
    zone: 'America/Los_Angeles',
    every: 'week' as const,
  };

  it('⭐ the show returns Jan 2, weekly: the next show is its calendar\'s next occurrence', () => {
    const p = new Program('cafe-hour', { ...base, calendar: [weekly] });
    // On a break in December, the next show is the return.
    expect(p.nextShowAt(Date.UTC(2026, 11, 10))).toBe(Date.UTC(2027, 0, 2, 18, 0));
    // After the return, the week rolls.
    expect(p.nextShowAt(Date.UTC(2027, 0, 2, 18, 0, 1))).toBe(Date.UTC(2027, 0, 9, 18, 0));
    expect(p.scheduleInWords(Date.UTC(2026, 11, 10))).toBe(
      'Saturdays at 10:00 America/Los_Angeles, from 2027-01-02',
    );
  });

  it('nothing on its calendar: no next show, no words; the record round-trips', () => {
    const p = new Program('cafe-hour', base);
    expect(p.nextShowAt(0)).toBeNull();
    expect(p.scheduleInWords(0)).toBe('');
    const q = new Program('cafe-hour', { ...base, calendar: [weekly] });
    expect(q.toData().calendar).toEqual([weekly]);
  });
});
