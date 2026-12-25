/**
 * EmploymentLogic roster-tick tests — the game-clock pass that maintains
 * each assignee's shift status. The clock is mocked to a computed instant
 * (weekday·86400 + hour·3600 game-seconds → decompose gives that weekday +
 * hour) so a `tickRoster()` call is deterministic — no reliance on the
 * recurring real-time schedule.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EmploymentApi } from '../../../../api/employment';
import { BankingApi } from '../../../../api/banking';
import { WorldClockApi } from '../../../../api/worldclock';
import { Quantity } from '../../../../lib/quantity';
import BusinessEntity from '../../Business';
import { EmployedMixin } from '../../../../lib/employment/Employed';
import { Idea } from '../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../api/stuff';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';

const BUSINESS = '/world/lounge/idea/business';
const TOLLA = '/world/lounge/agent/tolla';

class Worker extends EmployedMixin(Idea) {
  static _mixinName = 'Worker';
}

/** Game-seconds that decompose to `weekday` at `hour`. */
function instant(weekday: number, hour: number): Quantity<'s'> {
  return Quantity.of(weekday * 86_400 + hour * 3_600, 's');
}

function atClock(weekday: number, hour: number): number {
  const q = instant(weekday, hour);
  vi.spyOn(WorldClockApi, 'getNow').mockReturnValue(q);
  return q.rawValue();
}

function seedBusiness(): BusinessEntity {
  const b = makeStuffAtPath(() => new BusinessEntity(), BUSINESS);
  b.banksAt = BankingApi.defaultCustodianBank();
  b.positions = [
    { key: 'bartender', label: 'tending bar', wageRate: 12, fulfills: ['bartending'] },
  ];
  b.rosterSlots = [
    {
      positionKey: 'bartender',
      assignee: TOLLA,
      // Tolla's day shift, lifted from the seed: weekdays 0–4, hours [6,14).
      schedule: [{ days: [0, 1, 2, 3, 4], hours: [6, 14] }],
    },
  ];
  b.operatingLocations = ['/world/lounge/place/bar'];
  return b;
}

describe('EmploymentLogic.tickRoster', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lazy-materializes an off-shift record outside the window', () => {
    seedBusiness();
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    atClock(2, 20); // Wednesday 20:00 — off shift
    EmploymentApi.tickRoster();

    const emp = tolla.getEmployment(BUSINESS);
    expect(emp?.positionKey).toBe('bartender');
    expect(emp?.status).toBe('off-shift');
    expect(emp?.onShiftSince).toBeNull();
  });

  it('flips off→on and stamps onShiftSince inside the window', () => {
    seedBusiness();
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    const now = atClock(2, 10); // Wednesday 10:00 — on shift
    EmploymentApi.tickRoster();

    const emp = tolla.getEmployment(BUSINESS);
    expect(emp?.status).toBe('on-shift');
    expect(emp?.onShiftSince).toBe(now);
    expect(tolla.shiftState()).toBe('on-shift');
  });

  it('flips on→off and clears onShiftSince at shift end', () => {
    seedBusiness();
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);

    atClock(2, 10); // on
    EmploymentApi.tickRoster();
    expect(tolla.getEmployment(BUSINESS)?.status).toBe('on-shift');

    atClock(2, 20); // later — off
    EmploymentApi.tickRoster();
    const emp = tolla.getEmployment(BUSINESS);
    expect(emp?.status).toBe('off-shift');
    expect(emp?.onShiftSince).toBeNull();
    expect(tolla.shiftState()).toBe('off-shift');
  });

  it('does not resurrect a fired worker', async () => {
    const biz = seedBusiness();
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    // Materialize, then fire.
    atClock(2, 20);
    EmploymentApi.tickRoster();
    await biz.dismiss(tolla);
    expect(tolla.getEmployment(BUSINESS)?.status).toBe('fired');

    // A tick during the on-shift window leaves the terminal status alone.
    atClock(2, 10);
    EmploymentApi.tickRoster();
    expect(tolla.getEmployment(BUSINESS)?.status).toBe('fired');
  });

  it('is a no-op for an assignee that is not present', () => {
    seedBusiness();
    // No Tolla instance registered.
    atClock(2, 10);
    expect(() => EmploymentApi.tickRoster()).not.toThrow();
  });
});
