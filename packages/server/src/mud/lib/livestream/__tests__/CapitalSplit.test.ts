/**
 * CapitalSplit (capital-faucet D5): a gift is valued by the split entry in
 * effect when it was given, in integer cents — kept rounds half up and net is
 * paid less kept, so a $4.99 tier-1 sub is $2.50 kept and $2.49 net.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import { CapitalSplit } from '../CapitalSplit';
import { documentFile } from '../../../../../scripts/pack-roots';

function shipped(service: string): CapitalSplit {
  const file = documentFile(`/compact/executive/organization/capital/splits/${service}`);
  return new CapitalSplit(parse(readFileSync(file, 'utf-8')) as Record<string, unknown>);
}

const JAN = Date.parse('2026-01-09T20:00:00Z');

describe('the shipped splits', () => {
  it('a Twitch tier-1 sub: paid $4.99, Twitch kept $2.50, $2.49 reached the project', () => {
    expect(shipped('twitch').valueOf('sub', { tier: '1000' }, JAN)).toMatchObject({ paid: 499, kept: 250, net: 249, currency: 'USD' });
  });

  it('tiers 2 and 3 at their list prices', () => {
    const t = shipped('twitch');
    expect(t.valueOf('sub', { tier: '2000' }, JAN)).toMatchObject({ paid: 999, kept: 500, net: 499 });
    expect(t.valueOf('sub', { tier: '3000' }, JAN)).toMatchObject({ paid: 2499, kept: 1250, net: 1249 });
  });

  it('five gift subs: five times the tier price', () => {
    expect(shipped('twitch').valueOf('gift', { tier: '1000', count: 5 }, JAN)).toMatchObject({ paid: 2495, kept: 1248, net: 1247 });
  });

  it('500 bits: $5.00, a cent a bit', () => {
    const v = shipped('twitch').valueOf('bits', { count: 500 }, JAN);
    expect(v).toMatchObject({ net: 500 });
    expect(v).not.toHaveProperty('paid');
  });

  it('a Prime sub is what Twitch pays for it', () => {
    expect(shipped('twitch').valueOf('prime', {}, JAN)).toMatchObject({ net: 250 });
  });

  it('a $10 Super Chat: YouTube keeps $3.00', () => {
    expect(shipped('youtube').valueOf('superchat', { amountMicros: 10_000_000, currency: 'USD' }, JAN)).toMatchObject({ paid: 1000, kept: 300, net: 700 });
  });

  it('a ¥1,000 Super Chat is not US dollars', () => {
    expect(shipped('youtube').valueOf('superchat', { amountMicros: 1_000_000_000, currency: 'JPY' }, JAN)).toMatchObject({ outcome: 'not-usd', currency: 'JPY', amount: 100000 });
  });

  it('a membership at an unpriced level is unpriced', () => {
    expect(shipped('youtube').valueOf('member', { level: 'Patron' }, JAN)).toMatchObject({ outcome: 'unpriced' });
  });

  it('a Kick sub: $4.99, Kick kept $0.25', () => {
    expect(shipped('kick').valueOf('sub', {}, JAN)).toMatchObject({ paid: 499, kept: 25, net: 474 });
  });

  it('a product the row does not name is unpriced', () => {
    expect(shipped('kick').valueOf('kicks', { count: 100 }, JAN)).toMatchObject({ outcome: 'unpriced' });
  });

  it('every shipped split ships with no receiving channel (the owner fills it, F4)', () => {
    for (const s of ['twitch', 'youtube', 'kick']) expect(shipped(s).channel).toBe('');
  });
});

describe('dated entries', () => {
  const split = new CapitalSplit({
    service: 'twitch',
    channel: '42',
    effective: [
      { from: '2026-03-01', products: { sub: { price: 5.99, kept: 0.3, label: 'sub', words: 'w' } } },
      { from: '2026-01-01', products: { sub: { price: 4.99, kept: 0.5, label: 'sub', words: 'w' } } },
    ],
  });

  it('a gift is valued by the entry in effect when it was given', () => {
    expect(split.valueOf('sub', {}, JAN)).toMatchObject({ paid: 499, kept: 250, from: '2026-01-01' });
    expect(split.valueOf('sub', {}, Date.parse('2026-03-02T00:00:00Z'))).toMatchObject({ paid: 599, kept: 180, from: '2026-03-01' });
  });

  it('before the first entry nothing is priced', () => {
    expect(split.valueOf('sub', {}, Date.parse('2025-12-31T00:00:00Z'))).toMatchObject({ outcome: 'unpriced' });
  });
});

describe('a malformed row is a throw at parse (P3)', () => {
  it.each([
    [{ channel: '', effective: [] }, /service/],
    [{ service: 'x', channel: '', effective: [] }, /entry/],
    [{ service: 'x', channel: '', effective: [{ from: 'soon', products: {} }] }, /date/],
    [{ service: 'x', channel: '', effective: [{ from: '2026-01-01', products: { a: { label: 'a', words: 'w' } } }] }, /netEach or kept/],
    [{ service: 'x', channel: '', effective: [{ from: '2026-01-01', products: { a: { netEach: 1, price: 2, label: 'a', words: 'w' } } }] }, /netEach and a price/],
    [{ service: 'x', channel: '', effective: [{ from: '2026-01-01', products: { a: { kept: 2, label: 'a', words: 'w' } } }] }, /share/],
  ])('%j', (data, message) => {
    expect(() => new CapitalSplit(data as Record<string, unknown>)).toThrow(message);
  });
});
