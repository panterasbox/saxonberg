/**
 * EmploymentApi / EmploymentLogic tests — the gated relationship surface:
 * hire / fire / quit, the proprietor-authority check, and the Business
 * index (business-at-location + business-of-proprietor).
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EmploymentApi } from '../../../../api/employment';
import { BankingApi } from '../../../../api/banking';
import { AccessApi } from '../../../../api/access';
import { CompactApi } from '../../../../api/compact';
import BusinessEntity from '../../Business';
import { EmployedMixin } from '../../../../lib/employment/Employed';
import { Idea } from '../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../api/stuff';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';

const BUSINESS = '/world/lounge/idea/business';
const BAR = '/world/lounge/place/bar';
const DAVE = '/world/lounge/agent/dave';
const TOLLA = '/world/lounge/agent/tolla';

class Worker extends EmployedMixin(Idea) {
  static _mixinName = 'Worker';
}

function seedBusiness(): BusinessEntity {
  const b = makeStuffAtPath(() => new BusinessEntity(), BUSINESS);
  b.proprietorPath = DAVE;
  b.banksAt = BankingApi.defaultCustodianBank();
  b.positions = [
    { key: 'bartender', label: 'tending bar', wageRate: 12, fulfills: ['bartending'] },
  ];
  b.operatingLocations = [BAR];
  return b;
}

function seedWorker(path: string): Worker {
  return makeStuffAtPath(() => new Worker(), path);
}

describe('EmploymentApi / EmploymentLogic', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hires an actor into a position (record materializes)', async () => {
    const biz = seedBusiness();
    const tolla = seedWorker(TOLLA);
    const verdict = await biz.appoint(tolla, 'bartender');
    const emp = verdict.ok ? verdict.employment : null;
    expect(emp?.positionKey).toBe('bartender');
    expect(emp?.status).toBe('employed');
    const stored = tolla.getEmployment(BUSINESS);
    expect(stored?.organizationPath).toBe(BUSINESS);
    expect(stored?.status).toBe('employed');
  });

  it('fires and quits by flipping status (history preserved)', async () => {
    const biz = seedBusiness();
    const tolla = seedWorker(TOLLA);
    await biz.appoint(tolla, 'bartender');

    await biz.dismiss(tolla);
    expect(tolla.getEmployment(BUSINESS)?.status).toBe('fired');

    // A job already ended is not ended again (D206); a new one is.
    await tolla.quitJob(BUSINESS);
    expect(tolla.getEmployment(BUSINESS)?.status).toBe('fired');
    await biz.appoint(tolla, 'bartender');
    await tolla.quitJob(BUSINESS);
    expect(tolla.getEmployment(BUSINESS)?.status).toBe('quit');
  });

  it('finds the business operating at a location', () => {
    const biz = seedBusiness();
    expect(EmploymentApi.businessAt(BAR)).toBe(biz);
    expect(EmploymentApi.businessAt('/platform/place/void')).toBeNull();
  });

  it('finds the business a subject proprietors', () => {
    const biz = seedBusiness();
    const dave = seedWorker(DAVE);
    expect(EmploymentApi.businessOfProprietor(dave)).toBe(biz);
    const stranger = seedWorker('/world/lounge/agent/jory');
    expect(EmploymentApi.businessOfProprietor(stranger)).toBeNull();
  });

  it('recognizes the proprietor via the direct edge', async () => {
    const biz = seedBusiness();
    const dave = seedWorker(DAVE);
    await expect(biz.hasProprietor(dave)).resolves.toBe(true);
  });

  it('grants the operator override to the Prime Minister\'s SEAT (an office, never the founder)', async () => {
    const biz = seedBusiness();
    const stranger = seedWorker('/world/lounge/agent/jory');
    const holds = vi.spyOn(CompactApi, 'holdsOffice').mockResolvedValue(false);
    await expect(biz.hasProprietor(stranger)).resolves.toBe(
      false,
    );
    holds.mockResolvedValue(true);
    await expect(biz.hasProprietor(stranger)).resolves.toBe(
      true,
    );
    expect(holds).toHaveBeenCalledWith(stranger, 'prime-minister');
  });
});
