/**
 * Delegations — one body's delegations read at one moment (standing W10,
 * D40; the Votes Act art. 5): the latest event per member and house; a
 * member's own position overrides; a chain follows through; a cycle, a dead
 * end, a delegate off the roll or recused gives no position; the followed
 * ballot weighs the delegator and ramps from the later of the delegate's
 * position and the delegation; past the cap every delegation the delegate
 * carries is scaled evenly and the rest counts for no position.
 */

import { describe, it, expect } from 'vitest';
import { Delegations, type DelegationEvent, type DelegationMember } from '../Delegations';
import type { HouseBallot } from '../../vote/HouseCount';

const member = (name: string, scalar: number): DelegationMember => ({ accountKey: `account:${name}`, subject: `/p/${name}`, scalar });
const to = (from: string, who: string, atS = 0, house = 'labor'): DelegationEvent => ({
  kind: 'delegated',
  from: `account:${from}`,
  to: `account:${who}`,
  house,
  atS,
});
const held = (name: string, answer: number, sinceS = 0): HouseBallot => ({ subject: `/p/${name}`, answer, sinceS });
const ROLL = [member('tolla', 300), member('wren', 100), member('juno', 100), member('kes', 200), member('ash', 300)];
const NONE = new Set<string>();

describe('Delegations', () => {
  it('the latest event per member and house stands; a clear ends it', () => {
    const d = new Delegations([to('wren', 'tolla'), to('wren', 'kes', 5), to('juno', 'tolla'), { kind: 'cleared', from: 'account:juno', house: 'labor', atS: 9 }]);
    expect(d.rows('labor')).toEqual([{ from: 'account:wren', to: 'account:kes', house: 'labor', sinceS: 5 }]);
    expect(d.of('account:juno', 'labor')).toBeNull();
    expect(new Delegations([to('wren', 'tolla', 0, 'capital')]).rows('labor')).toEqual([]);
  });

  it('⭐ a delegation follows until the member speaks: their own position overrides', () => {
    const d = new Delegations([to('wren', 'tolla')]);
    const follows = d.resolve('labor', [held('tolla', 1)], NONE, ROLL, null);
    expect(follows.ballots).toContainEqual({ subject: '/p/wren', answer: 1, sinceS: 0, via: '/p/tolla' });
    expect(follows.carried).toEqual([{ delegate: '/p/tolla', answer: 1, delegators: ['/p/wren'], uncounted: 0, share: 1, through: {} }]);
    const speaks = d.resolve('labor', [held('tolla', 1), held('wren', 2)], NONE, ROLL, null);
    expect(speaks.ballots.filter((b) => b.subject === '/p/wren')).toEqual([held('wren', 2)]);
    expect(speaks.carried).toEqual([]);
  });

  it('⭐ a chain follows through; conviction from the later of the position and every delegation on it', () => {
    const d = new Delegations([to('wren', 'tolla', 50), to('tolla', 'kes', 10)]);
    const r = d.resolve('labor', [held('kes', 2, 30)], NONE, ROLL, null);
    // Wren named Tolla, not Kes: the count line says *Wren (through Tolla)*.
    expect(r.carried).toEqual([
      { delegate: '/p/kes', answer: 2, delegators: ['/p/tolla', '/p/wren'], uncounted: 0, share: 1, through: { '/p/wren': '/p/tolla' } },
    ]);
    expect(r.ballots.find((b) => b.subject === '/p/wren')).toMatchObject({ answer: 2, sinceS: 50 });
    expect(r.ballots.find((b) => b.subject === '/p/tolla')).toMatchObject({ answer: 2, sinceS: 30 });
  });

  it('⭐ a cycle counts nothing; nor a dead end, a delegate off the roll, a recused delegate', () => {
    const cycle = new Delegations([to('wren', 'tolla'), to('tolla', 'wren')]).resolve('labor', [], NONE, ROLL, null);
    expect(cycle.ballots).toEqual([]);
    expect(new Delegations([to('wren', 'tolla')]).resolve('labor', [], NONE, ROLL, null).ballots).toEqual([]);
    expect(new Delegations([to('wren', 'ghost')]).resolve('labor', [], NONE, ROLL, null).ballots).toEqual([]);
    const recused = new Delegations([to('wren', 'tolla')]).resolve('labor', [held('tolla', 1)], new Set(['/p/tolla']), ROLL, null);
    expect(recused.ballots).toEqual([]);
    expect(recused.carried).toEqual([]);
  });

  it('a recused member follows nobody and their own ballot is left out', () => {
    const r = new Delegations([to('wren', 'tolla')]).resolve('labor', [held('tolla', 1), held('juno', 2)], new Set(['/p/wren', '/p/juno']), ROLL, null);
    expect(r.ballots).toEqual([held('tolla', 1)]);
  });

  it('⭐ past the cap every delegation is scaled down evenly, and the excess counts for no position', () => {
    // total 1,000; a cap of 10% lets one delegate carry 100 of the 500 delegated to Ash.
    const d = new Delegations([to('tolla', 'ash'), to('wren', 'ash'), to('juno', 'ash', 7)]);
    const r = d.resolve('labor', [held('ash', 1)], NONE, ROLL, 0.1);
    const shares = r.ballots.filter((b) => b.via === '/p/ash').map((b) => b.share);
    expect(shares).toEqual([0.2, 0.2, 0.2]);
    expect(r.uncounted).toBeCloseTo(400); // 500 carried − 100
    expect(r.carried[0]).toMatchObject({ delegate: '/p/ash', uncounted: 400, share: 0.2 });
  });
});
