/**
 * Company's two class facts (idea-rows D14): a company is owned through its
 * cap table, so its OWNERS appoint when the row names no other authority,
 * and a hand it takes on starts work at once. A row states either only to
 * say otherwise.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach } from 'vitest';
import Company from '../Company';
import BusinessEntity from '../Business';
import { StuffApi } from '../../../api/stuff';
import { makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';

const PATH = '/world/testbed/idea/test-company';

describe('Company — what every company is', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  it('⭐ a company with no authority line is appointed by its owners', () => {
    const company = makeStuffAtPath(() => new Company(), PATH);
    expect(company.getAppointingAuthority()).toEqual({ kind: 'owners', organization: PATH });
  });

  it('a stated authority still wins', () => {
    const company = makeStuffAtPath(() => new Company(), PATH);
    company.appointingAuthority = { kind: 'office', office: 'prime-minister' };
    expect(company.getAppointingAuthority()).toEqual({ kind: 'office', office: 'prime-minister' });
  });

  it('a hand taken on starts work at once; a plain business still does not', () => {
    expect(makeStuffAtPath(() => new Company(), PATH).getStartsShiftOnHire()).toBe(true);
    const shop = makeStuffAtPath(() => new BusinessEntity(), '/world/testbed/idea/test-shop');
    expect(shop.getStartsShiftOnHire()).toBe(false);
    expect(shop.getAppointingAuthority()).toBeNull();
  });
});
