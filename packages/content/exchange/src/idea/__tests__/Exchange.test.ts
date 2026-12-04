/**
 * Exchange (the Exchange build) — one object, a Business: the works and the sale. (W9: the
 * register of lines is retired — the line is the character's, on the body's
 * snapshot.)
 *
 *  1. The works down refuse an app by name (`works-down`); up, nothing.
 *  2. ⭐⭐ The split: the publisher's main leg, the Exchange's cut
 *     `min(price, base + floor(price × rate))`, the makers' royalty
 *     `floor(cut × royaltyRate)` divided equally — a makerless sale keeps it
 *     all with the Exchange. One charge, by credential.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { BankingApi } from '@saxonberg/server/mud/api/banking';
import { EmploymentApi } from '@saxonberg/server/mud/api/employment';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import { makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import type { Charge } from '@saxonberg/server/mud/lib/banking/Charge';
import Exchange from '../Exchange';

const EXCHANGE = '/system/exchange/idea/exchange';
const PUBLISHER = '/world/testbed/idea/works';

/** The Exchange — one object: the Business that takes the cut IS the works. */
function works(): Exchange {
  const w = makeStuffAtPath(() => new Exchange(), EXCHANGE) as Exchange;
  vi.spyOn(w, 'getBanksAt').mockReturnValue('goodkin');
  return w;
}

beforeEach(() => {
  StuffApi.clearAll();
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the works', () => {
  it('down: every app is refused by name; up: nothing stops it', () => {
    const w = works();
    expect(w.worksRefusal('Calendar')).toBeNull();
    w.setWorksUp(false);
    const why = w.worksRefusal('Calendar');
    expect(why?.reason).toBe('/system/exchange/reasons/works-down');
    expect(why?.facts.app).toBe('Calendar');
    w.setWorksUp(true);
    expect(w.isWorksUp()).toBe(true);
  });
});

describe('the sale', () => {
  let charged: Charge[];
  beforeEach(() => {
    charged = [];
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) => {
      if (key === AppSettingKeys.exchangeCutBase) return '1';
      if (key === AppSettingKeys.exchangeCutRate) return '0.15';
      if (key === AppSettingKeys.exchangeRoyaltyRate) return '0.5';
      return '';
    });
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) =>
      ({ path, getBanksAt: () => 'goodkin' }) as never) as never);
    vi.spyOn(MixinApi, 'isBusiness').mockReturnValue(true);
    // The Exchange's own account (asked of itself), or the publisher's (found by path).
    vi.spyOn(EmploymentApi, 'operatingAccountOf').mockImplementation((async (b: { path?: string; getTemplatePath?: () => string }) =>
      (b.getTemplatePath?.() ?? b.path) === EXCHANGE ? 'acct-exchange' : 'acct-publisher') as never);
    vi.spyOn(BankingApi, 'ensureCorpoTreasury').mockImplementation(async (corpo: string) => `acct-${corpo}`);
    vi.spyOn(BankingApi, 'settle').mockImplementation(async (charge: Charge) => {
      charged.push(charge);
      return { method: 'credential' };
    });
  });

  const legs = (c: Charge): Record<string, number> => ({
    publisher: c.amount.minor - (c.splits ?? []).reduce((n, s) => n + s.amount.minor, 0),
    ...Object.fromEntries((c.splits ?? []).map((s) => [s.accountId, s.amount.minor])),
  });

  it('10z, one maker: 7.50 · 1.25 · 1.25 — the placeholder Terms', async () => {
    await works().sell({ listing: 'testbed-notes', price: BankingApi.money(10), publisher: PUBLISHER, makers: ['hollis'], reason: 'app: Notes' });
    expect(charged).toHaveLength(1);
    expect(charged[0]!.payeeAccountId).toBe('acct-publisher');
    // In minor (D14): cut = 100 + floor(1000 × 0.15) = 250, half of it the
    // maker's royalty — 7.50 · 1.25 · 1.25, exact where it rounded to 8 · 1 · 1.
    expect(legs(charged[0]!)).toEqual({ publisher: 750, 'acct-exchange': 125, 'acct-hollis': 125 });
  });

  it('100z, two makers: the royalty divides equally', async () => {
    await works().sell({ listing: 'x', price: BankingApi.money(100), publisher: PUBLISHER, makers: ['hollis', 'aevex'], reason: 'r' });
    // cut = 1 + 15 = 16; royalty = 8, 4 each; the Exchange keeps 8.
    expect(legs(charged[0]!)).toEqual({ publisher: 8400, 'acct-exchange': 800, 'acct-hollis': 400, 'acct-aevex': 400 });
  });

  it('a makerless carrier: the royalty stays with the Exchange', async () => {
    await works().sell({ listing: 'x', price: BankingApi.money(10), publisher: PUBLISHER, makers: [], reason: 'r' });
    expect(legs(charged[0]!)).toEqual({ publisher: 750, 'acct-exchange': 250 });
  });

  it('a publisher with no account refuses before anything settles', async () => {
    vi.spyOn(MixinApi, 'isBusiness').mockReturnValue(false);
    await expect(
      works().sell({ listing: 'x', price: BankingApi.money(10), publisher: PUBLISHER, makers: [], reason: 'r' }),
    ).rejects.toMatchObject({ reason: 'no-exchange' });
    expect(charged).toHaveLength(0);
  });
});
