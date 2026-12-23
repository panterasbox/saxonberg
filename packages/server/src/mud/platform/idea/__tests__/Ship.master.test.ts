/**
 * ⭐ Her master is whoever holds her company's `master` seat (river D36) —
 * appointed by `house appoint`, read by `mayBeSteeredBy` (river-d 25–31).
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Ship from '../Ship';
import Company from '../Company';
import { BankingApi } from '../../../api/banking';
import { StuffApi } from '../../../api/stuff';
import { EmployedMixin } from '../../../lib/employment/Employed';
import { ContainerMixin } from '../../../lib/spatial/Container';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { NamedMixin } from '../../../lib/description/Named';
import { Idea } from '../../../lib/stuff/Idea';
import { makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';

const OUTFIT = '/test/ostrander/idea/outfit';

class Hand extends EmployedMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea)))) {
  static _mixinName = 'ShipMasterHand';
}

describe('her master holds her company’s master seat', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('appointed master, she answers his helm; nobody else', async () => {
    const company = makeStuffAtPath(() => new Company(), OUTFIT);
    company.banksAt = BankingApi.defaultCustodianBank();
    company.positions = [{ key: 'master', label: 'in the wheelhouse', wageRate: 5, noun: 'master', hiring: 'on-the-spot' }] as never;
    const ship = makeStuffAtPath(() => new Ship(), '/test/ostrander/structure');
    ship.setHouse(OUTFIT);
    const hand = makeStuffAtPath(() => new Hand(), '/platform/agent/Avatar/master-1');
    const stranger = makeStuffAtPath(() => new Hand(), '/platform/agent/Avatar/stranger-1');
    const verdict = await company.appoint(hand, 'master');
    expect(verdict.ok, JSON.stringify(verdict)).toBe(true);
    expect(ship.mayBeSteeredBy(hand)).toBe(true);
    expect(ship.mayBeSteeredBy(stranger)).toBe(false);
  });
});
