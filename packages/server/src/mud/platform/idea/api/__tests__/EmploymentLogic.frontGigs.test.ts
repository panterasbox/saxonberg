/**
 * ⭐ Play's gigs (front-page D81 — *goods and gigs, any house*) —
 * `EmploymentApi.frontGigs`: every live house's open PAID seats, read off
 * the help-wanted sign's own `openings()`, highest pay first, each the seat
 * in words, the house's public name and the seat's own pay phrase.
 *
 * A seat hired from a guild is Make's; a reviewed seat no ad names has no
 * way in; an unpaid, filled or closed house's seat is not a gig. B6: words,
 * a house's name and the pay phrase only.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import BusinessEntity from '../../Business';
import { EmploymentApi } from '../../../../api/employment';
import { StuffApi } from '../../../../api/stuff';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';

const BAR = '/stuff/test/gigs/idea/bar';
const SHOP = '/stuff/test/gigs/idea/shop';

function seat(over: Record<string, unknown> = {}): Record<string, unknown> {
  return { key: 'bartender', noun: 'bartender', label: 'tending bar', wageRate: 1, headcount: 2, ...over };
}

function house(path: string, name: string, positions: Record<string, unknown>[]): BusinessEntity {
  const biz = makeStuffAtPath(() => new BusinessEntity(), path);
  biz.banksAt = 'goodkin';
  biz.setName(name);
  biz.positions = positions as never;
  return biz;
}

beforeEach(() => {
  StuffApi.clearAll();
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('EmploymentApi.frontGigs — Play\'s gigs (front-page D81)', () => {
  it('⭐ any house\'s open paid seats, highest pay first, in the seat\'s own words and pay phrase', async () => {
    house(BAR, "Dave's Bar", [seat(), seat({ key: 'cleaner', noun: 'cleaner', label: 'cleaning' })]);
    house(SHOP, 'the chandlery', [seat({ key: 'shop-hand', noun: 'shop-hand', label: 'shelving', wageRate: 3, headcount: 1 })]);
    expect(await EmploymentApi.frontGigs(3)).toEqual({
      rows: [
        { words: 'Shop hand', house: 'the chandlery', pay: '3 zorkmids a game-hour' },
        { words: 'Bartender', house: "Dave's Bar", pay: '1 zorkmid a game-hour' },
        { words: 'Cleaner', house: "Dave's Bar", pay: '1 zorkmid a game-hour' },
      ],
      total: 3,
    });
    expect((await EmploymentApi.frontGigs(1)).rows).toHaveLength(1);
    expect((await EmploymentApi.frontGigs(1)).total).toBe(3);
  });

  it('a rate agreed at hire says so, as the seat\'s pay phrase does, and sorts after a figure', async () => {
    house(BAR, "Dave's Bar", [seat(), seat({ key: 'door', noun: 'doorman', label: 'on the door', wageRate: 0, compensation: { basis: 'negotiated' } })]);
    expect((await EmploymentApi.frontGigs(3)).rows).toEqual([
      { words: 'Bartender', house: "Dave's Bar", pay: '1 zorkmid a game-hour' },
      { words: 'Doorman', house: "Dave's Bar", pay: "the rate is agreed when you're hired" },
    ]);
  });

  it('not a gig: an unpaid seat, a seat with no place open, a closed house', async () => {
    const bar = house(BAR, "Dave's Bar", [seat({ wageRate: 0 }), seat({ key: 'cleaner', noun: 'cleaner', headcount: undefined })]);
    expect(await EmploymentApi.frontGigs(3)).toEqual({ rows: [], total: 0 });
    bar.positions = [seat()] as never;
    vi.spyOn(bar, 'isClosed').mockReturnValue(true);
    expect(await EmploymentApi.frontGigs(3)).toEqual({ rows: [], total: 0 });
  });

  it('not Play\'s: a seat hired from a guild (Make lists it), a reviewed seat no ad lets you apply for', async () => {
    house(BAR, "Dave's Bar", [
      seat({ hiring: 'members', requires: { member: '/guild/test' } }),
      seat({ key: 'runner', noun: 'runner', label: 'running', hiring: 'reviewed' }),
    ]);
    expect(await EmploymentApi.frontGigs(3)).toEqual({ rows: [], total: 0 });
  });

  it('B6: words, a house\'s name and the pay phrase only — no path, holder or id', async () => {
    house(BAR, "Dave's Bar", [seat()]);
    const text = JSON.stringify(await EmploymentApi.frontGigs(3));
    expect(text).not.toMatch(/\/(?:stuff|goods|nature|platform)\/|Avatar|bartender"/);
  });
});
