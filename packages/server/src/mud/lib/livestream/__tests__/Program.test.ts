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
  slot: null,
  returnsOn: '',
  feeds: {},
  runner: null,
};

describe('Program.hostPlayerId', () => {
  it('a home-owned program is its owner\'s, whoever runs it', () => {
    expect(new Program('cafe-hour', base).hostPlayerId()).toBe('p-ada');
    expect(new Program('cafe-hour', { ...base, runner: 'p-bo' }).hostPlayerId()).toBe('p-ada');
  });

  it('an institution\'s program is its runner\'s, else nobody\'s', () => {
    const owned = { ...base, owner: '/compact/executive', ownerName: 'executive' };
    expect(new Program('pm-hour', { ...owned, runner: 'p-bo' }).hostPlayerId()).toBe('p-bo');
    expect(new Program('pm-hour', owned).hostPlayerId()).toBeNull();
  });

  it('a path below a home is not a home', () => {
    expect(new Program('x1', { ...base, owner: '/home/p-ada/club' }).hostPlayerId()).toBeNull();
  });
});
