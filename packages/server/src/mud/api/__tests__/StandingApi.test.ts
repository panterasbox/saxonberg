/**
 * StandingApi — standing, for every chamber (one standing, the owner
 * 2026-12-11). Covers that each stock's read goes to its earning source —
 * Play to `ConsumerLogic`, Make to `LaborLogic` plus the ledger's merit
 * awards, Fund to the standing ledger — and that `bandOf` reads the band;
 * and the staged override (floor D31): read first, for any stock, cleared
 * with `null`, and `@TestOnly` so no world but a test world can set it.
 */

import '../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { StandingApi } from '../standing';
import { InfluenceStanding } from '../../lib/standing/InfluenceStanding';
import { Band } from '../../lib/standing/Band';
import { ConsumerLogic } from '../../platform/idea/api/ConsumerLogic';
import { LaborLogic } from '../../platform/idea/api/LaborLogic';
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
  it('reads Play from its earning source', () => {
    warmLedger();
    const stub = new InfluenceStanding(S, 'consumer', 7, Band.fromScalar(7));
    vi.spyOn(ConsumerLogic.prototype, 'standingOf').mockReturnValue(stub);
    const st = StandingApi.standingOf(S, 'consumer');
    expect(st).toBe(stub);
    expect(StandingApi.bandOf(S, 'consumer').name).toBe('familiar'); // 7 ≥ familiar(5)
  });

  it('reads Make from its earning source, with the ledger’s merit awards added', () => {
    warmLedger();
    const earned = new InfluenceStanding(S, 'labor', 20, Band.fromScalar(20));
    vi.spyOn(LaborLogic.prototype, 'standingOf').mockReturnValue(earned);
    const awarded = vi.spyOn(StandingLogic.prototype, 'withAwards').mockImplementation((base) => base);
    expect(StandingApi.standingOf(S, 'labor')).toBe(earned);
    expect(awarded).toHaveBeenCalledWith(earned, 'labor');
    expect(StandingApi.bandOf(S, 'labor').name).toBe('established'); // 20 ≥ established(20)
  });

  it('reads Fund from the standing ledger, the subject and the account roll-up both', () => {
    warmLedger();
    const stub = new InfluenceStanding(S, 'capital', 3, Band.fromScalar(3));
    vi.spyOn(StandingLogic.prototype, 'standingOf').mockReturnValue(stub);
    const forAccount = vi.spyOn(StandingLogic.prototype, 'standingForAccount').mockReturnValue(stub);
    expect(StandingApi.standingOf(S, 'capital')).toBe(stub);
    expect(StandingApi.standingForAccount('account:u', [S], 'capital')).toBe(stub);
    expect(forAccount).toHaveBeenCalledWith('account:u', [S]);
  });

  it('⭐ a staged figure answers first, for any stock, and clears with null (floor D31)', () => {
    warmLedger();
    const real = new InfluenceStanding(S, 'consumer', 1, Band.fromScalar(1));
    vi.spyOn(ConsumerLogic.prototype, 'standingOf').mockReturnValue(real);
    const zero = new InfluenceStanding(S, 'capital', 0, Band.fromScalar(0));
    vi.spyOn(StandingLogic.prototype, 'standingOf').mockReturnValue(zero);

    StandingApi.stageStandingForTest(S, 'capital', 40);
    StandingApi.stageStandingForTest(S, 'consumer', 12);
    StandingApi.stageStandingForTest(S, 'labor', 3);
    expect(StandingApi.standingOf(S, 'capital').scalar).toBe(40);
    expect(StandingApi.standingOf(S, 'capital').stock).toBe('capital');
    expect(StandingApi.standingOf(S, 'consumer').scalar).toBe(12);
    expect(StandingApi.standingOf(S, 'labor').scalar).toBe(3);
    expect(StandingApi.bandOf(S, 'capital').name).toBe(Band.fromScalar(40).name);

    StandingApi.stageStandingForTest(S, 'consumer', null);
    expect(StandingApi.standingOf(S, 'consumer')).toBe(real);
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
    vi.spyOn(ConsumerLogic.prototype, 'append').mockResolvedValue();
    await StandingApi.append('consumer', { subject: S, realAt: 1 });
    expect(revision()).toBe(before + 2);
    // A write that throws still counts: something may have landed.
    vi.spyOn(LaborLogic.prototype, 'recompute').mockRejectedValue(new Error('down'));
    await expect(StandingApi.recompute('labor')).rejects.toThrow('down');
    expect(revision()).toBe(before + 3);
    // A read moves nothing.
    StandingApi.standingOf(S, 'capital');
    expect(revision()).toBe(before + 3);
  });

  it('⭐ D220 (audit #5): the log append and the scoring pass are test seams — withheld in a world somebody plays in', () => {
    const seams = SecurityApi.getTestOnlyMembers(StandingApi);
    expect(seams?.has('append')).toBe(true);
    expect(seams?.has('recompute')).toBe(true);
  });

  it('the revision is the floor\'s alone — anyone else is refused', () => {
    expect(() => StandingApi.revision()).toThrow();
  });
});
