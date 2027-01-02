/**
 * `BankingApi.bankFor` (the Exchange build, D9) — which bank a `bank` verb
 * means: the counter here wins; else the one bank app on your line; two apps
 * and no name ask which (never pick); `at <bank>` names one; none is *no
 * bank here*. Only the apps a carrier shows count.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { Refusal } from '../../errors';
import { AddressApi } from '../../../api/address';
import { BankingApi } from '../../../api/banking';
import { AppApi } from '../../../api/app';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { makeStuff } from '../../security/__tests__/test-setup';
import BankApp from '../../../platform/idea/BankApp';
import BankCounter from '../../../platform/thing/BankCounter';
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
  it('no counter, no app: no bank here', async () => {
    actAs(person([]));
    expect(await BankingApi.bankFor(undefined, null)).toMatchObject({ ok: false, reason: 'no-bank-here' });
  });

  it('one bank app answers away from a counter, with no counter for cash', async () => {
    actAs(person([app('goodkin')]));
    expect(await BankingApi.bankFor(undefined, null)).toEqual({ ok: true, bank: 'goodkin', counter: null });
  });

  it('two bank apps and no name: asks which, naming both', async () => {
    actAs(person([app('goodkin'), app('testbed-bank')]));
    const a = await BankingApi.bankFor(undefined, null);
    expect(a).toMatchObject({ ok: false, reason: 'bank-which' });
    expect(!a.ok && a.facts.banks).toBe('goodkin and testbed-bank');
    expect(await BankingApi.bankFor('goodkin', null)).toEqual({ ok: true, bank: 'goodkin', counter: null });
  });

  it('at a counter, the counter wins; naming the counter keeps it', async () => {
    actAs(person([app('goodkin'), app('testbed-bank')]));
    const here = counter('testbed-bank');
    expect(await BankingApi.bankFor(undefined, here)).toEqual({ ok: true, bank: 'testbed-bank', counter: here });
    expect(await BankingApi.bankFor('goodkin', here)).toEqual({ ok: true, bank: 'goodkin', counter: null });
  });

  it('⭐ #191: an app whose license has lapsed does not bank — its own refusal, named or not', async () => {
    const lapsed = app('goodkin');
    const why = new Refusal('license-lapsed', { app: 'Goodkin', listing: 'goodkin-bank' });
    actAs(person([lapsed], true, new Map([[lapsed, why]])));
    expect(await BankingApi.bankFor(undefined, null)).toMatchObject({ ok: false, reason: 'license-lapsed' });
    expect(await BankingApi.bankFor('goodkin', null)).toMatchObject({ ok: false, reason: 'license-lapsed' });
    // The counter here is the counter, whatever the app says.
    expect(await BankingApi.bankFor('goodkin', counter('goodkin'))).toMatchObject({ ok: true, bank: 'goodkin' });
  });

  it('⭐⭐ the Land Bank is for ground: whoever names it is told so, and who would have them and where', async () => {
    actAs(person([]));
    const branch = makeStuff(() => new BankCounter());
    branch.setCorpoKey('goodkin');
    vi.spyOn(AppApi, 'setting').mockReturnValue('goodkin');
    vi.spyOn(AddressApi, 'resolveLocalityFor').mockResolvedValue({ getName: () => 'Market Street' } as never);
    for (const word of ['land bank', 'land-bank', 'the Land Bank']) {
      for (const here of [null, counter('goodkin')]) {
        expect(await BankingApi.bankFor(word, here), word).toEqual({ ok: false, reason: 'land-bank-for-ground', facts: { bank: 'Goodkin', street: 'Market Street' } });
      }
    }
    StuffApi.destruct(branch);
    expect(await BankingApi.bankFor('land bank', null)).toEqual({ ok: false, reason: 'land-bank-for-ground', facts: { bank: 'Goodkin' } });
  });

  it('a bank neither here nor on the line is unknown', async () => {
    actAs(person([app('goodkin')]));
    expect(await BankingApi.bankFor('nowhere', null)).toMatchObject({ ok: false, reason: 'bank-unknown' });
  });

  it('apps on a line no carrier shows do not count', async () => {
    actAs(person([app('goodkin')], false));
    expect(await BankingApi.bankFor(undefined, null)).toMatchObject({ ok: false, reason: 'no-bank-here' });
  });

  it('a bank app with no bank is a content defect, refused', async () => {
    const a = makeStuff(() => new BankApp());
    expect(() => a.setBank('')).toThrow(/names its bank/);
  });
});
