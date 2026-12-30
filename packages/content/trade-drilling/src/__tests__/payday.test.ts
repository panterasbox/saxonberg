/**
 * The outfit's payday (sweep-2 D238): a hand let go is not signed on again, and
 * a wage that cannot settle keeps that hand's hours and stops nobody else's.
 */

import '@saxonberg/server/test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiagnosticApi } from '@saxonberg/server/mud/api/diagnostics';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { EmploymentApi } from '@saxonberg/server/mud/api/employment';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import { EmployedMixin } from '@saxonberg/server/mud/lib/employment/Employed';
import { makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import DrillingOutfit from '../idea/DrillingOutfit';

class Hand extends EmployedMixin(Idea) {}

const OUTFIT = '/test/idea/outfit';
const DAY = 86_400;
let now: number;
let outfit: DrillingOutfit;
let hands: Record<'ash' | 'moss' | 'wren', Hand>;

const shift = (hand: Hand): { status: string; since: number | null } => {
  const e = hand.getEmployment(OUTFIT)!;
  return { status: e.status, since: e.onShiftSince };
};
const hire = (who: string): Hand => {
  const hand = makeStuffAtPath(() => new Hand(), `/test/hand/${who}`);
  hand.employments = [{ organizationPath: OUTFIT, positionKey: 'roustabout', status: 'on-shift', hiredAt: 1, onShiftSince: 100 }] as never;
  return hand;
};

beforeEach(async () => {
  StuffApi.clearAll();
  now = 1000;
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's') as never);
  outfit = makeStuffAtPath(() => new DrillingOutfit(), OUTFIT);
  hands = { ash: hire('ash'), moss: hire('moss'), wren: hire('wren') };
  vi.spyOn(EmploymentApi, 'employeesOf').mockReturnValue(Object.values(hands).map((h) => h.getIdentityPath()!));
  await outfit.payDay(); // opens the book
  now += DAY;
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('DrillingOutfit.payDay', () => {
  it('⭐⭐ a hand let go while an earlier one is paid is neither paid nor signed on again', async () => {
    const paid: string[] = [];
    vi.spyOn(EmploymentApi, 'settleShiftWage').mockImplementation(async (_b, who) => {
      paid.push(who);
      if (paid.length === 1) hands.moss.employments = [{ ...hands.moss.employments![0]!, status: 'quit', onShiftSince: null }] as never;
    });
    await outfit.payDay();
    expect(paid).toEqual(['/test/hand/ash', '/test/hand/wren']);
    expect(shift(hands.moss).status).toBe('quit');
    expect(shift(hands.ash)).toEqual({ status: 'on-shift', since: now });
  });

  it('⭐⭐ a wage that will not settle keeps the hours for the next payday, and the next hand is paid', async () => {
    const said = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined as never);
    const settle = vi.spyOn(EmploymentApi, 'settleShiftWage').mockRejectedValueOnce(new Error('the ledger is away')).mockResolvedValue(undefined);
    await outfit.payDay();
    expect(settle).toHaveBeenCalledTimes(3);
    expect(shift(hands.ash)).toEqual({ status: 'on-shift', since: 100 });
    expect(shift(hands.wren)).toEqual({ status: 'on-shift', since: now });
    expect(said.mock.calls[0]?.[0].message).toContain('/test/hand/ash');
  });
});
