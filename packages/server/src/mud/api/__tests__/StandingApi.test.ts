/**
 * StandingApi — standing, for every chamber (one standing, the owner
 * 2026-12-11; one ledger for three chambers, standing plan W1). Covers that
 * every stock's read goes to the standing ledger's fold, the subject and the
 * account roll-up both; and the staged override (floor D31): read first, for
 * any stock, cleared with `null`, and `@TestOnly` so no world but a test
 * world can set it.
 */

import '../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { StandingApi, STOCK_LEVEL } from '../standing';
import { InfluenceStanding } from '../../lib/standing/InfluenceStanding';
import { Band } from '../../lib/standing/Band';
import { StandingLogic } from '../../platform/idea/api/StandingLogic';
import LedgerStandings from '../../platform/idea/standings/LedgerStandings';
import { SecurityApi } from '../security';
import { ExecutionContextApi } from '../execution-context';
import { FloorLogic } from '../../platform/idea/api/FloorLogic';
import { makeStuff } from '../../lib/security/__tests__/test-setup';

afterEach(() => {
  vi.restoreAllMocks();
  for (const stock of ['consumer', 'capital', 'labor'] as const) StandingApi.stageStandingForTest(S, stock, null);
});

const S = '/platform/agent/Avatar/subject';

/** The ledger's fold is warm (no database in a unit test). */
function warmLedger(): void {
  vi.spyOn(LedgerStandings.prototype, 'isWarm').mockReturnValue(true);
}

describe('StandingApi', () => {
  it('⭐ every chamber is the account\'s (W1)', () => {
    expect(STOCK_LEVEL).toEqual({ consumer: 'account', labor: 'account', capital: 'account' });
  });

  it('reads every chamber from the standing ledger, the subject and the account roll-up both', () => {
    warmLedger();
    for (const stock of ['consumer', 'labor', 'capital'] as const) {
      const stub = new InfluenceStanding(S, stock, 3, Band.fromScalar(3));
      const of = vi.spyOn(StandingLogic.prototype, 'standingOf').mockReturnValue(stub);
      const forAccount = vi.spyOn(StandingLogic.prototype, 'standingForAccount').mockReturnValue(stub);
      expect(StandingApi.standingOf(S, stock)).toBe(stub);
      expect(StandingApi.standingForAccount('account:u', [S], stock)).toBe(stub);
      expect(of).toHaveBeenCalledWith(S, stock);
      expect(forAccount).toHaveBeenCalledWith('account:u', [S], stock);
      vi.restoreAllMocks();
      warmLedger();
    }
  });

  it('⭐ a staged figure answers first, for any stock, and clears with null (floor D31)', () => {
    warmLedger();
    const zero = new InfluenceStanding(S, 'capital', 0, Band.fromScalar(0));
    vi.spyOn(StandingLogic.prototype, 'standingOf').mockReturnValue(zero);
    vi.spyOn(StandingLogic.prototype, 'bandFor').mockImplementation((_stock, scalar) => Band.fromScalar(scalar));

    StandingApi.stageStandingForTest(S, 'capital', 40);
    StandingApi.stageStandingForTest(S, 'consumer', 12);
    StandingApi.stageStandingForTest(S, 'labor', 3);
    expect(StandingApi.standingOf(S, 'capital').scalar).toBe(40);
    expect(StandingApi.standingOf(S, 'capital').stock).toBe('capital');
    expect(StandingApi.standingOf(S, 'consumer').scalar).toBe(12);
    expect(StandingApi.standingOf(S, 'labor').scalar).toBe(3);
    expect(StandingApi.bandOf(S, 'capital').name).toBe(Band.fromScalar(40).name);

    StandingApi.stageStandingForTest(S, 'capital', null);
    expect(StandingApi.standingOf(S, 'capital')).toBe(zero);
  });

  it('staging is @TestOnly — withheld from any world that is not a test world', () => {
    expect(SecurityApi.getTestOnlyMembers(StandingApi)?.has('stageStandingForTest')).toBe(true);
  });

  it('⭐ every standing write moves the revision the floor keeps (floor D108)', async () => {
    warmLedger();
    // The read is the floor's alone: read it in FloorLogic's frame.
    const floor = makeStuff(() => new FloorLogic());
    const revision = (): number =>
      ExecutionContextApi.runRoot(floor, 'test', () => StandingApi.revision(), { acting: { system: 'test' } });
    const before = revision();
    StandingApi.stageStandingForTest(S, 'capital', 5);
    expect(revision()).toBe(before + 1);
    // A write that throws still counts: something may have landed.
    vi.spyOn(StandingLogic.prototype, 'award').mockRejectedValue(new Error('down'));
    await expect(StandingApi.award('make', 'wren', '5', 'x')).rejects.toThrow('down');
    expect(revision()).toBe(before + 2);
    // A read moves nothing.
    StandingApi.standingOf(S, 'capital');
    expect(revision()).toBe(before + 2);
  });

  it('the revision is the floor\'s alone — anyone else is refused', () => {
    expect(() => StandingApi.revision()).toThrow();
  });

  it('⭐ the retired doors are gone (§ Retired)', () => {
    for (const gone of ['grant', 'regrant', 'participationOf', 'laborOf', 'append', 'recompute', 'eventsFor', 'fundLine']) {
      expect((StandingApi as unknown as Record<string, unknown>)[gone]).toBeUndefined();
    }
  });
});
