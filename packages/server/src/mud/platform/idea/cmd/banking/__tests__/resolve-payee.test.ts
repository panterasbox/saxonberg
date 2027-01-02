/**
 * ⭐ **A fiscal act names an organization by its path, loaded on use**
 * (hiring audit). `treasury appropriate … to <target>`, `reserve override`
 * and `reserve retire` once found organizations only among the LIVE ones,
 * so appropriating to a company nothing had loaded yet failed. A
 * `/`-leading target is followed at the act (`EmploymentApi.
 * resolveOrganization`); a name still resolves among the live ones.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import TreasuryAppropriateController from '../treasury/TreasuryAppropriateController';
import BusinessEntity from '../../../Business';
import { StuffApi } from '../../../../../api/stuff';
import { EmploymentApi } from '../../../../../api/employment';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';

const COMPANY = '/stuff/test/payee/idea/acme-productions';

/** Reaches the protected resolver the three fiscal controllers share. */
class Probe extends TreasuryAppropriateController {
  static payee(asked: string): Promise<{ key: string; label: string } | null> {
    return this.resolvePayee(asked, { location: { getTemplatePath: () => '/test/street/corner' } } as never);
  }
}

let company: BusinessEntity;

beforeEach(() => {
  StuffApi.clearAll();
  company = makeStuffAtPath(() => new BusinessEntity(), COMPANY);
  company.setName('Acme Productions');
});

afterEach(() => vi.restoreAllMocks());

describe('resolvePayee — an organization by path is loaded on use', () => {
  it('⭐ a path names a company nothing has loaded: followed at the act', async () => {
    // Not live: no organization search can find it, only the authored path.
    StuffApi.unregister(company);
    const singleton = vi
      .spyOn(StuffApi, 'singleton')
      .mockImplementation(async (path: string) => {
        if (path !== COMPANY) throw new Error(`no row at ${path}`);
        return company as unknown as Stuff;
      });
    const payee = await Probe.payee(COMPANY);
    expect(singleton).toHaveBeenCalledWith(COMPANY);
    expect(payee).toEqual({ key: company.getAccountPath(), label: 'Acme Productions' });
  });

  it('a live company by path resolves without a load', async () => {
    const singleton = vi.spyOn(StuffApi, 'singleton');
    const payee = await Probe.payee(COMPANY);
    expect(payee?.label).toBe('Acme Productions');
    expect(singleton).not.toHaveBeenCalled();
  });

  it('a name still resolves among the live organizations', async () => {
    expect((await Probe.payee('acme productions'))?.label).toBe('Acme Productions');
  });

  it('⭐ any other path is ground, and `here` is the ground stood on: whose coffers, its account says (alpha-money D13)', async () => {
    vi.spyOn(StuffApi, 'singleton').mockRejectedValue(new Error('no row'));
    expect(await Probe.payee('/test/street')).toEqual({ key: '/test/street', label: '/test/street' });
    expect(await Probe.payee('here')).toEqual({ key: '/test/street/corner', label: 'here' });
  });

  it('a name nobody has answers nothing — the caller refuses', async () => {
    expect(await Probe.payee('nobody')).toBeNull();
    expect(await EmploymentApi.resolveOrganization('  ')).toBeNull();
  });
});
