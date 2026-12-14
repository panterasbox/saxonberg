/**
 * `BankingApi.bankFor` (the Exchange build, D9) — which bank a `bank` verb
 * means: the counter here wins; else the one bank app on your line; two apps
 * and no name ask which (never pick); `at <bank>` names one; none is *no
 * bank here*. Only the apps a carrier shows count.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { Refusal } from '../../errors';
import { BankingApi } from '../../../api/banking';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { makeStuff } from '../../security/__tests__/test-setup';
import BankApp from '../../../platform/idea/BankApp';
import type { Stuff } from '../../stuff/Stuff';
import type { Bank } from '../Bank';

function app(bank: string): BankApp {
  const a = makeStuff(() => new BankApp());
  a.setBank(bank);
  return a;
}

/** A person: the apps are their own (the line is the character's); `reached` is whether a carrier shows it. */
function person(apps: BankApp[], reached = true, refused: Map<BankApp, Refusal> = new Map()): Stuff {
  return {
    getHostedApps: () => apps,
    lineReach: () => ({ ok: () => reached }),
    appRefusal: (a: BankApp) => refused.get(a) ?? null,
  } as unknown as Stuff;
}

const counter = (bank: string): Stuff & Bank => ({ getBank: () => bank }) as unknown as Stuff & Bank;

function actAs(who: Stuff): void {
  vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(who as never);
  vi.spyOn(MixinApi, 'isHasLine').mockReturnValue(true);
}

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('bankFor', () => {
  it('no counter, no app: no bank here', () => {
    actAs(person([]));
    expect(BankingApi.bankFor(undefined, null)).toMatchObject({ ok: false, reason: 'no-bank-here' });
  });

  it('one bank app answers away from a counter, with no counter for cash', () => {
    actAs(person([app('goodkin')]));
    expect(BankingApi.bankFor(undefined, null)).toEqual({ ok: true, bank: 'goodkin', counter: null });
  });

  it('two bank apps and no name: asks which, naming both', () => {
    actAs(person([app('goodkin'), app('testbed-bank')]));
    const a = BankingApi.bankFor(undefined, null);
    expect(a).toMatchObject({ ok: false, reason: 'bank-which' });
    expect(!a.ok && a.facts.banks).toBe('goodkin and testbed-bank');
    expect(BankingApi.bankFor('goodkin', null)).toEqual({ ok: true, bank: 'goodkin', counter: null });
  });

  it('at a counter, the counter wins; naming the counter keeps it', () => {
    actAs(person([app('goodkin'), app('testbed-bank')]));
    const here = counter('testbed-bank');
    expect(BankingApi.bankFor(undefined, here)).toEqual({ ok: true, bank: 'testbed-bank', counter: here });
    expect(BankingApi.bankFor('goodkin', here)).toEqual({ ok: true, bank: 'goodkin', counter: null });
  });

  it('⭐ #191: an app whose license has lapsed does not bank — its own refusal, named or not', () => {
    const lapsed = app('goodkin');
    const why = new Refusal('license-lapsed', { app: 'Goodkin', listing: 'goodkin-bank' });
    actAs(person([lapsed], true, new Map([[lapsed, why]])));
    expect(BankingApi.bankFor(undefined, null)).toMatchObject({ ok: false, reason: 'license-lapsed' });
    expect(BankingApi.bankFor('goodkin', null)).toMatchObject({ ok: false, reason: 'license-lapsed' });
    // The counter here is the counter, whatever the app says.
    expect(BankingApi.bankFor('goodkin', counter('goodkin'))).toMatchObject({ ok: true, bank: 'goodkin' });
  });

  it('a bank neither here nor on the line is unknown', () => {
    actAs(person([app('goodkin')]));
    expect(BankingApi.bankFor('nowhere', null)).toMatchObject({ ok: false, reason: 'bank-unknown' });
  });

  it('apps on a line no carrier shows do not count', () => {
    actAs(person([app('goodkin')], false));
    expect(BankingApi.bankFor(undefined, null)).toMatchObject({ ok: false, reason: 'no-bank-here' });
  });

  it('a bank app with no bank is a content defect, refused', () => {
    const a = makeStuff(() => new BankApp());
    expect(() => a.setBank('')).toThrow(/names its bank/);
  });
});
