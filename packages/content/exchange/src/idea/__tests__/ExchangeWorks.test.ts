/**
 * ExchangeWorks (the Exchange build) — the register of lines, the works,
 * and the sale.
 *
 *  1. ⭐ A line is filed under the Exchange's own branch and read back as
 *     written; a closed line, a foreign path or another kind reads as none.
 *  2. The works down refuse an app by name (`works-down`); up, nothing.
 *  3. ⭐⭐ The split: the publisher's main leg, the Exchange's cut
 *     `min(price, base + floor(price × rate))`, the makers' royalty
 *     `floor(cut × royaltyRate)` divided equally — a makerless sale keeps it
 *     all with the Exchange. One charge, by credential.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { BankingApi } from '@saxonberg/server/mud/api/banking';
import { EmploymentApi } from '@saxonberg/server/mud/api/employment';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import { Money } from '@saxonberg/server/mud/lib/banking/Money';
import { makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import type { Charge } from '@saxonberg/server/mud/lib/banking/Charge';
import ExchangeWorks, { LINE_KIND } from '../ExchangeWorks';

const WORKS = '/system/exchange/idea/works';
const EXCHANGE = '/system/exchange/idea/exchange';
const PUBLISHER = '/world/testbed/idea/works';

let docs: Map<string, { kind: string; data: Record<string, unknown> }>;
function installDocuments(): void {
  docs = new Map();
  vi.spyOn(DocumentApi, 'saveToRegister').mockImplementation((async (
    _register: unknown,
    path: string,
    data: Record<string, unknown>,
  ) => {
    docs.set(path, { kind: LINE_KIND, data: { ...data } });
  }) as never);
  vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) => {
    const doc = docs.get(path);
    return doc === undefined
      ? null
      : ({ getPath: () => path, getKind: () => doc.kind, getData: () => doc.data } as never);
  });
}

function works(): ExchangeWorks {
  const w = makeStuffAtPath(() => new ExchangeWorks(), WORKS) as ExchangeWorks;
  w.setRegisterPrefix('/system/exchange/lines');
  w.setRegisterOwner('/system/exchange');
  w.setRegisterKind(LINE_KIND);
  w.setAuthority(EXCHANGE);
  return w;
}

beforeEach(() => {
  StuffApi.clearAll();
  installDocuments();
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the register of lines', () => {
  it('files a line under the Exchange\'s own branch and reads it back', async () => {
    const w = works();
    const record = {
      subscriber: '/platform/agent/Avatar/p1',
      installedApps: ['/platform/idea/app/messages', '/platform/idea/app/wallet'],
      credentials: [{ kind: 'travel' as const, registered: ['/world/x/node'] }],
    };
    await w.fileLine('p1', record);
    expect(docs.has('/system/exchange/lines/p1')).toBe(true);
    expect(await w.readLine('p1')).toEqual(record);
    expect(await w.readLine('p2')).toBeNull();
  });

  it('a closed line reads as none; another kind is dropped', async () => {
    const w = works();
    await w.fileLine('p1', { subscriber: 'x', installedApps: [], credentials: [] });
    await w.closeLine('p1');
    expect(await w.readLine('p1')).toBeNull();
    docs.set('/system/exchange/lines/p3', { kind: 'map', data: { subscriber: 'y', installedApps: [], credentials: [] } });
    expect(await w.readLine('p3')).toBeNull();
  });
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
    vi.spyOn(EmploymentApi, 'operatingAccountOf').mockImplementation((async (b: { path: string }) =>
      b.path === EXCHANGE ? 'acct-exchange' : 'acct-publisher') as never);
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

  it('10z, one maker: 8 · 1 · 1 — the placeholder Terms', async () => {
    await works().sell({ listing: 'testbed-notes', price: Money.of(10, 'z'), publisher: PUBLISHER, makers: ['hollis'], reason: 'app: Notes' });
    expect(charged).toHaveLength(1);
    expect(charged[0]!.payeeAccountId).toBe('acct-publisher');
    expect(legs(charged[0]!)).toEqual({ publisher: 8, 'acct-exchange': 1, 'acct-hollis': 1 });
  });

  it('100z, two makers: the royalty divides equally', async () => {
    await works().sell({ listing: 'x', price: Money.of(100, 'z'), publisher: PUBLISHER, makers: ['hollis', 'aevex'], reason: 'r' });
    // cut = 1 + 15 = 16; royalty = 8, 4 each; the Exchange keeps 8.
    expect(legs(charged[0]!)).toEqual({ publisher: 84, 'acct-exchange': 8, 'acct-hollis': 4, 'acct-aevex': 4 });
  });

  it('a makerless carrier: the royalty stays with the Exchange', async () => {
    await works().sell({ listing: 'x', price: Money.of(10, 'z'), publisher: PUBLISHER, makers: [], reason: 'r' });
    expect(legs(charged[0]!)).toEqual({ publisher: 8, 'acct-exchange': 2 });
  });

  it('a publisher with no account refuses before anything settles', async () => {
    vi.spyOn(MixinApi, 'isBusiness').mockReturnValue(false);
    await expect(
      works().sell({ listing: 'x', price: Money.of(10, 'z'), publisher: PUBLISHER, makers: [], reason: 'r' }),
    ).rejects.toMatchObject({ reason: 'no-exchange' });
    expect(charged).toHaveLength(0);
  });
});
